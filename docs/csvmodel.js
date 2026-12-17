// ST_ModSettings CSV: parsing, validation against the manager's rules (docs/AUTHORING.md) and writing.
// A classic script (window.CsvModel) so index.html works from file://; also a CommonJS module for the tests.
(function (root) {
  "use strict";

  var TYPES = ["Bool", "Int", "Float", "Choice"];
  var APPLY_ON = ["Live", "WorldReload"];
  // Field order in the written CSV; which fields a type keeps.
  var FIELDS = [
    ["Type", "type"], ["Default", "default"], ["Min", "min"], ["Max", "max"], ["Step", "step"],
    ["Choices", "choices"], ["Label", "label"], ["Description", "description"], ["Order", "order"],
    ["ApplyOn", "applyOn"], ["Category", "category"], ["Scope", "scope"], ["Slider", "slider"],
  ];
  var V2_ONLY = { category: true };
  var V3_ONLY = { scope: true, slider: true };
  var NUMERIC_ONLY = { min: true, max: true, step: true };
  var KEY_RE = /^[A-Za-z0-9_]+$/;
  var INT_RE = /^-?\d+$/;
  var FLOAT_RE = /^-?(\d+\.?\d*|\.\d+)$/;

  function emptySetting() {
    return {
      key: "", type: "Float", default: "", min: "", max: "", step: "", choices: "",
      label: "", description: "", order: "", applyOn: "", category: "", scope: "Server", slider: true,
    };
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = "";
    var quoted = false;
    var i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    for (; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; }
        } else {
          cell += c;
        }
      } else if (c === '"') {
        quoted = true;
      } else if (c === ",") {
        row.push(cell); cell = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        rows.push(row); row = [];
      } else {
        cell += c;
      }
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return !(r.length === 1 && r[0] === ""); });
  }

  function quote(value) {
    return /[",\r\n]|^\s|\s$/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  }

  function toCsv(rows) {
    return rows.map(function (r) { return r.map(quote).join(","); }).join("\r\n") + "\r\n";
  }

  function fromCsv(text) {
    var rows = parseCsv(text);
    var model = { displayName: "", summary: "", description: "", categoryDescriptions: {}, settings: [], extra: [], warnings: [] };
    if (rows.length && rows[0][0] === "Key") {
      rows = rows.slice(1);
    } else {
      model.warnings.push("No Key,SourceString header; reading all rows as settings.");
    }
    // The version decides how the other rows are read, wherever its row is.
    var version = "1";
    rows.forEach(function (r) {
      if (r[0] === "Mod.FormatVersion") version = r.length > 1 ? r[1] : "";
    });
    if (version !== "1" && version !== "2" && version !== "3") {
      model.warnings.push("Mod.FormatVersion is " + version + "; it will be saved as 1, 2 or 3.");
    }
    var v3 = version === "3";
    var v2 = version === "2" || v3;
    var byKey = {};
    var fieldOf = {};
    FIELDS.forEach(function (f) { fieldOf[f[0]] = f[1]; });
    rows.forEach(function (r) {
      var fullKey = r[0] || "";
      var value = r.length > 1 ? r[1] : "";
      var dot = fullKey.indexOf(".");
      var key = dot < 0 ? "" : fullKey.slice(0, dot);
      var field = dot < 0 ? "" : fullKey.slice(dot + 1);
      var ignoredInV1 = function () {
        model.extra.push([fullKey, value]);
        model.warnings.push(fullKey + " is ignored in format 1; kept as is.");
      };
      if (key === "Mod") {
        if (field === "DisplayName") { model.displayName = value; return; }
        if (field === "FormatVersion") return;
        if (field === "Description" || field === "Summary") {
          if (!v2) { ignoredInV1(); return; }
          model[field === "Summary" ? "summary" : "description"] = value;
          return;
        }
      } else if (key === "Category" && /\.Description$/.test(field) && field.length > ".Description".length) {
        if (!v2) { ignoredInV1(); return; }
        model.categoryDescriptions[field.slice(0, -".Description".length)] = value;
        return;
      } else if (key && fieldOf[field] && V2_ONLY[fieldOf[field]] && !v2) {
        model.extra.push([fullKey, value]);
        model.warnings.push(fullKey + " is ignored in format 1; kept as is.");
        return;
      } else if (key && fieldOf[field] && V3_ONLY[fieldOf[field]] && !v3) {
        model.extra.push([fullKey, value]);
        model.warnings.push(fullKey + " is ignored in format " + version + "; kept as is.");
        return;
      } else if (key && fieldOf[field]) {
        if (!byKey[key]) {
          byKey[key] = emptySetting();
          byKey[key].key = key;
          model.settings.push(byKey[key]);
        }
        var prop = fieldOf[field];
        if (prop === "scope") {
          var scope = value.trim().toLowerCase();
          byKey[key].scope = scope === "player" ? "Player" : "Server";
          if (scope !== "player" && scope !== "server") {
            model.warnings.push(fullKey + " is " + value + "; read as Server.");
          }
        } else if (prop === "slider") {
          byKey[key].slider = value.trim().toLowerCase() !== "false";
        } else {
          byKey[key][prop] = value;
        }
        return;
      }
      model.extra.push([fullKey, value]);
      model.warnings.push("Unknown row " + fullKey + "; kept as is.");
    });
    return model;
  }

  function blank(value) {
    return value == null || String(value).trim() === "";
  }

  // "3" only when a Player setting or a numeric setting without slider is used, "2" only when a format 2 field
  // is used, so a table without them still loads in older managers.
  function formatVersion(model) {
    var v3 = model.settings.some(function (s) {
      return s.scope === "Player" || (s.slider === false && (s.type === "Int" || s.type === "Float"));
    });
    if (v3) return "3";
    if (!blank(model.description) || !blank(model.summary)) return "2";
    if (describedCategories(model).length) return "2";
    return model.settings.some(function (s) { return !blank(s.category); }) ? "2" : "1";
  }

  // Categories with a non-blank description: the ones settings use first (in list order), then the rest.
  function describedCategories(model) {
    var descs = model.categoryDescriptions || {};
    var names = categories(model).concat(Object.keys(descs));
    return names.filter(function (n, i) { return names.indexOf(n) === i && !blank(descs[n]); });
  }

  function toCsvText(model) {
    var version = formatVersion(model);
    var rows = [["Key", "SourceString"], ["Mod.FormatVersion", version]];
    if (model.displayName) rows.push(["Mod.DisplayName", model.displayName]);
    if (!blank(model.summary)) rows.push(["Mod.Summary", model.summary]);
    if (!blank(model.description)) rows.push(["Mod.Description", model.description]);
    describedCategories(model).forEach(function (n) {
      rows.push(["Category." + n + ".Description", model.categoryDescriptions[n]]);
    });
    model.settings.forEach(function (s) {
      var numeric = s.type === "Int" || s.type === "Float";
      FIELDS.forEach(function (f) {
        var prop = f[1];
        if (NUMERIC_ONLY[prop] && !numeric) return;
        if (prop === "choices" && s.type !== "Choice") return;
        if (V2_ONLY[prop] && blank(s[prop])) return;
        if (prop === "scope") { if (s.scope === "Player") rows.push([s.key + ".Scope", "Player"]); return; }
        if (prop === "slider") { if (numeric && s.slider === false) rows.push([s.key + ".Slider", "false"]); return; }
        if (s[prop] === "" || s[prop] == null) return;
        rows.push([s.key + "." + f[0], s[prop]]);
      });
    });
    (model.extra || []).forEach(function (r) { rows.push([r[0], r[1]]); });
    return toCsv(rows);
  }

  // Non-empty categories, trimmed, once each, in list order.
  function categories(model) {
    var out = [];
    model.settings.forEach(function (s) {
      var c = (s.category || "").trim();
      if (c && out.indexOf(c) < 0) out.push(c);
    });
    return out;
  }

  // Rows as the panel shows them: [{header}] or [{setting: index}]. Settings sort by Order (StringToInt in the
  // manager: a bad value is 0, ties keep list order); uncategorized first, then each category at its first setting.
  function panelOrder(model) {
    var sorted = model.settings.map(function (s, i) { return i; }).sort(function (a, b) {
      return (parseInt(model.settings[a].order, 10) || 0) - (parseInt(model.settings[b].order, 10) || 0);
    });
    var cat = function (i) { return (model.settings[i].category || "").trim(); };
    var rows = [];
    sorted.forEach(function (i) { if (!cat(i)) rows.push({ setting: i }); });
    var done = [];
    sorted.forEach(function (i) {
      var c = cat(i);
      if (!c || done.indexOf(c) >= 0) return;
      done.push(c);
      rows.push({ header: c });
      sorted.forEach(function (j) { if (cat(j) === c) rows.push({ setting: j }); });
    });
    return rows;
  }

  function choiceList(s) {
    return s.choices === "" ? [] : s.choices.split(";");
  }

  function validateSetting(s, add) {
    if (!s.key) add("key", "Key is required.");
    else if (!KEY_RE.test(s.key)) add("key", "Key may use Latin letters, digits and _ only.");
    else if (s.key === "Mod") add("key", "Key Mod is reserved for the Mod.* rows.");
    else if (s.key === "Category") add("key", "Key Category is reserved for the Category.* rows.");

    if (TYPES.indexOf(s.type) < 0) {
      add("type", "Type must be Bool, Int, Float or Choice.");
    } else if (s.type === "Bool") {
      if (!/^(true|false|1|0)$/i.test(s.default)) add("default", "Default must be true, false, 1 or 0.");
    } else if (s.type === "Choice") {
      var options = choiceList(s);
      if (!options.length || options.some(function (o) { return o.trim() === ""; })) {
        add("choices", "Choices need at least one option, separated by ; with no empty ones.");
      } else if (!INT_RE.test(s.default) || +s.default < 0 || +s.default >= options.length) {
        add("default", "Default must be an option index from 0 to " + (options.length - 1) + ".");
      }
    } else {
      var re = s.type === "Int" ? INT_RE : FLOAT_RE;
      var what = s.type === "Int" ? "a whole number" : "a number";
      if (!re.test(s.default)) add("default", "Default must be " + what + ".");
      var minOk = re.test(s.min);
      var maxOk = re.test(s.max);
      if (!minOk) add("min", "Min must be " + what + ".");
      if (!maxOk) add("max", "Max must be " + what + ".");
      else if (minOk && +s.min > +s.max) add("max", "Max must not be less than Min.");
      if (s.step !== "" && (!re.test(s.step) || +s.step <= 0)) add("step", "Step must be " + what + " above 0.");
    }

    if (!s.label) add("label", "Label is required.");
    if (s.order !== "" && !INT_RE.test(s.order)) add("order", "Order must be a whole number.");
    if (s.applyOn !== "" && APPLY_ON.indexOf(s.applyOn) < 0) add("applyOn", "ApplyOn must be Live or WorldReload.");
  }

  // Returns [{setting: index, field, message}] in setting order; empty when the manager will accept every setting.
  function validateModel(model) {
    var errors = [];
    var seen = {};
    model.settings.forEach(function (s, i) {
      var add = function (field, message) { errors.push({ setting: i, field: field, message: message }); };
      var lower = s.key.toLowerCase();
      if (s.key && seen[lower]) {
        add("key", "Key " + s.key + " is used twice.");
        var rest = [];
        validateSetting(s, function (f, m) { if (f !== "key") rest.push({ setting: i, field: f, message: m }); });
        errors = errors.concat(rest);
        return;
      }
      if (s.key) seen[lower] = true;
      validateSetting(s, add);
    });
    return errors;
  }

  // Switches the type, keeping values that still fit: 1.0 becomes 1 for Int, Bool/Choice get a valid default.
  function changeType(s, type) {
    s.type = type;
    if (type === "Int") {
      ["default", "min", "max", "step"].forEach(function (p) {
        if (/^-?\d+\.0*$/.test(s[p])) s[p] = String(parseInt(s[p], 10));
      });
    }
    if (type === "Bool" && !/^(true|false|1|0)$/i.test(s.default)) s.default = "true";
    if (type === "Choice" && !INT_RE.test(s.default)) s.default = "0";
  }

  var api = {
    TYPES: TYPES, APPLY_ON: APPLY_ON, emptySetting: emptySetting, parseCsv: parseCsv, toCsv: toCsv,
    fromCsv: fromCsv, toCsvText: toCsvText, formatVersion: formatVersion, validateModel: validateModel,
    choiceList: choiceList, categories: categories, panelOrder: panelOrder,
    changeType: changeType,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CsvModel = api;
})(this);
