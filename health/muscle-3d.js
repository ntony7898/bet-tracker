/* 3D Muscle Guide for the Workout tab of Tony's Health app.
   100% original code: the figure is built procedurally from Three.js primitives (no external meshes or assets).
   Adds a Sessions | 3D Muscle Guide switch to #tab-workout, a rotatable clay figure with 17 tappable muscle
   groups, 7-day recency shading from data/health.json, and a detail panel from data/muscle-guide.json. */
(function () {
  "use strict";

  var MUSCLES = [
    { id: "chest", label: "Chest", side: "front" },
    { id: "front_delts", label: "Front delts", side: "front" },
    { id: "side_delts", label: "Side delts", side: "front" },
    { id: "rear_delts", label: "Rear delts", side: "back" },
    { id: "biceps", label: "Biceps", side: "front" },
    { id: "triceps", label: "Triceps", side: "back" },
    { id: "forearms", label: "Forearms", side: "both" },
    { id: "abs", label: "Abs", side: "front" },
    { id: "obliques", label: "Obliques", side: "front" },
    { id: "traps", label: "Traps", side: "back" },
    { id: "lats", label: "Lats", side: "back" },
    { id: "mid_back", label: "Mid back", side: "back" },
    { id: "lower_back", label: "Lower back", side: "back" },
    { id: "glutes", label: "Glutes", side: "back" },
    { id: "quads", label: "Quads", side: "front" },
    { id: "hamstrings", label: "Hamstrings", side: "back" },
    { id: "calves", label: "Calves", side: "back" }
  ];
  var IDS = MUSCLES.map(function (m) { return m.id; });
  function muscleInfo(id) { for (var i = 0; i < MUSCLES.length; i++) if (MUSCLES[i].id === id) return MUSCLES[i]; return null; }

  var FALLBACK = {
    chest: ["chest", "bench", "pec", "pecs", "fly", "flye", "flyes", "push-up", "push up", "pushup", "dips"],
    front_delts: ["front delt", "shoulder press", "overhead press", "military press", "arnold", "front raise"],
    side_delts: ["lateral raise", "side delt", "side raise", "upright row"],
    rear_delts: ["rear delt", "face pull", "reverse fly", "reverse pec", "rear raise"],
    biceps: ["biceps", "bicep", "curl", "curls"],
    triceps: ["triceps", "tricep", "pushdown", "push down", "skull", "kickback", "close-grip", "close grip"],
    forearms: ["forearm", "wrist curl", "farmer", "grip"],
    abs: ["abs", "ab", "crunch", "knee raise", "leg raise", "flutter", "heel tap", "plank", "core", "sit-up", "sit up"],
    obliques: ["oblique", "russian twist", "side plank", "woodchop", "wood chop", "side bend"],
    traps: ["traps", "trap", "shrug"],
    lats: ["lats", "lat", "pulldown", "pull-down", "pull up", "pull-up", "pullup", "chin-up", "chin up"],
    mid_back: ["row", "rows", "mid back", "mid-back", "rhomboid"],
    lower_back: ["lower back", "back extension", "hyperextension", "good morning", "superman"],
    glutes: ["glute", "hip thrust", "bridge", "romanian", "rdl", "split squat", "bulgarian", "kickback"],
    quads: ["quad", "squat", "leg press", "leg extension", "lunge", "split squat", "step-up", "step up"],
    hamstrings: ["hamstring", "leg curl", "romanian", "rdl", "deadlift", "good morning"],
    calves: ["calf", "calves", "calve"]
  };
  var NEGATIVE = {
    biceps: ["leg curl", "leg curls", "forearm curl", "forearm curls", "wrist curl", "hamstring curl", "nordic"],
    mid_back: ["upright row"],
    chest: ["reverse fly"]
  };
  var TITLE_RULES = [
    { re: /\bback\b/, ids: ["lats", "mid_back", "traps"] },
    { re: /\bshoulders\b|\bshoulder day\b/, ids: ["front_delts", "side_delts", "rear_delts"] },
    { re: /\blegs?\b/, ids: ["quads", "hamstrings", "glutes", "calves"] },
    { re: /\barms\b/, ids: ["biceps", "triceps", "forearms"] },
    { re: /\bpush\b/, ids: ["chest", "front_delts", "triceps"] },
    { re: /\bpull\b/, ids: ["lats", "mid_back", "biceps"] }
  ];

  var COLORS = {
    stone: 0xd2c2ad,
    base: 0xc4b39d,
    recent: 0xc2542f,
    mid: 0xd99a3e,
    old: 0xecc9a3,
    selected: 0x168a80
  };
  var CSS_COLORS = { stone: "#D9CBB8", recent: "#C2542F", mid: "#D99A3E", old: "#ECC9A3" };

  var S = { mode: "sessions", selected: "chest", recency: true, sub: "exercises", equip: "All", shoulder: false, rotY: 0, rotX: 0 };
  var guide = null, guideState = "idle";
  var health = null;
  var recencyMap = {};
  var viewer = null;
  var sessionsNodes = [];
  var wrap = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function parseDate(iso) { var p = iso.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function fmtShort(iso) { var d = parseDate(iso); return DOW[d.getDay()] + ", " + MON[d.getMonth()] + " " + d.getDate(); }
  function dayDiff(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); }

  function loadHealth() {
    if (health) return Promise.resolve(health);
    if (window.__HEALTH_DATA__) { health = window.__HEALTH_DATA__; return Promise.resolve(health); }
    return fetch("data/health.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) { health = d; return d; });
  }
  function loadGuide() {
    if (guideState === "ok" || guideState === "loading") return Promise.resolve(guide);
    guideState = "loading";
    var p = window.__MUSCLE_GUIDE__ ? Promise.resolve(window.__MUSCLE_GUIDE__) :
      fetch("data/muscle-guide.json", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    return p.then(function (g) {
      if (!g || !g.muscles) throw new Error("bad guide");
      guide = g; guideState = "ok"; return g;
    }).catch(function () { guide = null; guideState = "missing"; return null; });
  }
  // Hank's muscle-guide.json groups 12 muscles (shoulders together, upper_back together). Map the 17 model IDs onto them.
  var GROUP_MAP = {
    chest: ["chest"], front_delts: ["shoulders", "front_delts"], side_delts: ["shoulders", "side_delts"], rear_delts: ["shoulders", "rear_delts"],
    biceps: ["biceps"], triceps: ["triceps"], forearms: ["forearms"], abs: ["abs"], obliques: ["obliques", "abs"],
    traps: ["traps", "upper_back"], lats: ["lats"], mid_back: ["mid_back", "upper_back"], lower_back: ["lower_back", "upper_back"],
    glutes: ["glutes"], quads: ["quads"], hamstrings: ["hamstrings"], calves: ["calves"]
  };
  var guideIndex = null;
  function normalizeGuide(g) {
    var idx = {};
    var list = Array.isArray(g.muscles) ? g.muscles : Object.keys(g.muscles).map(function (k) { var m = g.muscles[k] || {}; if (!m.id) m.id = k; return m; });
    list.forEach(function (m) { if (m && m.id) idx[m.id] = m; });
    g.__equipment = listOf(g.equipmentList || g.equipmentOptions).map(String);
    g.__kw = g.recencyKeywords && typeof g.recencyKeywords === "object" ? g.recencyKeywords : {};
    return idx;
  }
  function guideMuscle(id) {
    if (!guide) return null;
    if (!guideIndex) guideIndex = normalizeGuide(guide);
    var cands = GROUP_MAP[id] || [id];
    for (var i = 0; i < cands.length; i++) if (guideIndex[cands[i]]) return guideIndex[cands[i]];
    return guideIndex[id] || null;
  }

  function kwMatch(text, kw) {
    kw = String(kw).toLowerCase().trim();
    if (!kw) return false;
    if (kw.length <= 4 && kw.indexOf(" ") < 0 && kw.indexOf("-") < 0) {
      var re = new RegExp("(^|[^a-z])" + kw.replace(/[.*+?^\x24{}()|[\]\\]/g, "\\$&") + "(s|es)?([^a-z]|$)", "i");
      return re.test(text);
    }
    return text.indexOf(kw) >= 0;
  }
  function keywordsFor(id) {
    var list = (FALLBACK[id] || []).slice();
    var gm = guideMuscle(id);
    if (gm && Array.isArray(gm.matchKeywords)) gm.matchKeywords.forEach(add);
    function add(k) { var kk = String(k).toLowerCase(); if (list.indexOf(kk) < 0) list.push(kk); }
    if (guide) {
      if (!guideIndex) guideIndex = normalizeGuide(guide);
      (GROUP_MAP[id] || [id]).forEach(function (gid) { if (Array.isArray(guide.__kw[gid])) guide.__kw[gid].forEach(add); });
    }
    return list;
  }
  function musclesInText(text, isTitle) {
    text = " " + String(text || "").toLowerCase() + " ";
    var hit = {};
    IDS.forEach(function (id) {
      var t = text;
      (NEGATIVE[id] || []).forEach(function (n) { t = t.split(n).join(" "); });
      if (keywordsFor(id).some(function (k) { return kwMatch(t, k); })) hit[id] = true;
    });
    if (isTitle) TITLE_RULES.forEach(function (r) { if (r.re.test(text)) r.ids.forEach(function (id) { hit[id] = true; }); });
    return hit;
  }
  function cleanText(t) { return String(t || "").replace(/shoulder[- ]friendly/gi, " "); }
  var IGNORE_ITEM = /^(sauna|.*incline walk|.*treadmill.*walk|walk)$/i;
  function computeRecency() {
    recencyMap = {};
    if (!health || !health.days || !health.days.length) return null;
    var days = health.days.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    var latest = days[days.length - 1].date;
    days.forEach(function (d) {
      var w = d.workout;
      if (!w) return;
      var items = Array.isArray(w.items) ? w.items : [];
      if (w.status !== "done") return;
      var ago = dayDiff(latest, d.date);
      if (ago < 0 || ago > 6) return;
      var hits = {}, anyItem = false;
      items.forEach(function (it) {
        if (!it || !it.name) return;
        if (/^\s*(skipped|none)\b/i.test(String(it.detail || ""))) return;
        if (IGNORE_ITEM.test(String(it.name).trim())) return;
        var h = musclesInText(cleanText(it.name), false);
        for (var k in h) { hits[k] = true; anyItem = true; }
      });
      // Title names the split (e.g. "Legs + abs"); "shoulder-friendly" is stripped so it never implies shoulder work.
      // Workout notes are never used for matching.
      var titleHits = musclesInText(cleanText(w.title), true);
      for (var k3 in titleHits) hits[k3] = true;
      for (var id in hits) {
        var cur = recencyMap[id];
        if (!cur || d.date > cur.date) recencyMap[id] = { date: d.date, title: w.title || "Workout", ago: ago };
      }
    });
    return latest;
  }
  function bucket(id) {
    var r = recencyMap[id];
    if (!r) return "stone";
    if (r.ago <= 2) return "recent";
    if (r.ago <= 4) return "mid";
    return "old";
  }

  function buildFigure(THREE) {
    var root = new THREE.Group();
    var muscleMeshes = {};
    var baseMat = new THREE.MeshStandardMaterial({ color: COLORS.base, roughness: 0.72, metalness: 0.0 });
    function stoneMat() { return new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.62, metalness: 0.0 }); }

    function place(m, x, y, z, sx, sy, sz, rx, ry, rz) {
      m.position.set(x, y, z);
      if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      root.add(m);
      return m;
    }
    function base(geo, x, y, z, sx, sy, sz, rx, ry, rz) { return place(new THREE.Mesh(geo, baseMat), x, y, z, sx, sy, sz, rx, ry, rz); }
    function muscle(id, geo, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = place(new THREE.Mesh(geo, stoneMat()), x, y, z, sx, sy, sz, rx, ry, rz);
      m.userData.muscle = id;
      (muscleMeshes[id] = muscleMeshes[id] || []).push(m);
      return m;
    }
    var S1 = new THREE.SphereGeometry(1, 44, 30);
    // smooth tapered limb: lathe profile, radius rTop at top -> rBot at bottom, rounded ends
    function taper(rTop, rBot, len) {
      var pts = [], i, n = 10;
      var rc = Math.min(rTop, rBot) * 0.9;
      for (i = 0; i <= n; i++) { var t = i / n; pts.push(new THREE.Vector2(Math.sin(t * Math.PI / 2) * rBot, -len / 2 - Math.cos(t * Math.PI / 2) * rc * 0.8)); }
      pts.push(new THREE.Vector2(rTop, len / 2));
      for (i = 1; i <= n; i++) { var u = i / n; pts.push(new THREE.Vector2(Math.cos(u * Math.PI / 2) * rTop, len / 2 + Math.sin(u * Math.PI / 2) * rTop * 0.8)); }
      pts.reverse();
      return new THREE.LatheGeometry(pts, 32);
    }

    // ---- head, neck ----
    base(S1, 0, 1.69, 0.004, 0.088, 0.112, 0.096);
    base(new THREE.CylinderGeometry(0.044, 0.056, 0.11, 24), 0, 1.535, -0.006);

    // ---- torso core: chest -> waist -> pelvis, smooth lathe ----
    var prof = [
      [0.001, 0.86], [0.10, 0.865], [0.15, 0.90], [0.162, 0.95], [0.15, 1.0], [0.128, 1.06],
      [0.124, 1.12], [0.14, 1.19], [0.162, 1.27], [0.176, 1.35], [0.172, 1.42], [0.15, 1.47], [0.09, 1.50], [0.001, 1.505]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var torso = base(new THREE.LatheGeometry(prof, 48), 0, 0, 0);
    torso.scale.set(1, 1, 0.64);

    [-1, 1].forEach(function (s) {
      // shoulder joint
      base(S1, s * 0.205, 1.425, 0, 0.062, 0.06, 0.06);
      // upper arm (tapers to elbow), slight outward angle
      var ua = base(taper(0.054, 0.044, 0.27), s * 0.228, 1.29, 0);
      ua.rotation.z = s * 0.09;
      // forearm, wider near elbow
      base(S1, s * 0.25, 1.15, 0, 0.046, 0.05, 0.044);
      var fa = base(taper(0.046, 0.03, 0.26), s * 0.258, 1.03, 0.004);
      fa.rotation.z = s * 0.06;
      // hand
      base(S1, s * 0.272, 0.875, 0.012, 0.03, 0.054, 0.018);
      // thigh
      var th = base(taper(0.08, 0.058, 0.37), s * 0.084, 0.70, 0);
      th.rotation.z = s * -0.02;
      // knee
      base(S1, s * 0.082, 0.515, 0.004, 0.056, 0.05, 0.054);
      // lower leg
      var ll = base(taper(0.052, 0.034, 0.44), s * 0.082, 0.275, -0.004);
      // foot
      var ft = base(S1, s * 0.083, 0.036, 0.05, 0.044, 0.034, 0.11);
    });

    // ---- muscles ----
    [-1, 1].forEach(function (s) {
      // pecs: broad plates on the chest, angled down toward the sternum
      muscle("chest", S1, s * 0.072, 1.372, 0.078, 0.082, 0.062, 0.042, 0, 0, s * -0.12);
      // deltoids wrap the shoulder
      muscle("front_delts", S1, s * 0.196, 1.43, 0.036, 0.05, 0.06, 0.04);
      muscle("side_delts", S1, s * 0.232, 1.428, -0.002, 0.044, 0.068, 0.056, 0, 0, s * 0.14);
      muscle("rear_delts", S1, s * 0.196, 1.43, -0.042, 0.05, 0.058, 0.04);
      // biceps / triceps bellies
      var bi = muscle("biceps", S1, s * 0.226, 1.305, 0.03, 0.038, 0.082, 0.032);
      bi.rotation.z = s * 0.09;
      var tri = muscle("triceps", S1, s * 0.236, 1.30, -0.03, 0.04, 0.092, 0.032);
      tri.rotation.z = s * 0.09;
      // forearm: outer belly
      var fo = muscle("forearms", S1, s * 0.262, 1.06, 0.004, 0.04, 0.105, 0.038);
      fo.rotation.z = s * 0.06;
      // obliques along the waist sides
      muscle("obliques", S1, s * 0.108, 1.105, 0.03, 0.034, 0.11, 0.052, 0, 0, s * -0.04);
      // traps: slope from neck to shoulder, visible from back and slightly from front
      muscle("traps", S1, s * 0.072, 1.468, -0.05, 0.088, 0.04, 0.042, 0, 0, s * 0.38);
      // lats: wings from under the arm down to the waist
      muscle("lats", S1, s * 0.1, 1.25, -0.062, 0.072, 0.135, 0.046, 0, 0, s * -0.2);
      // lower back erectors
      muscle("lower_back", S1, s * 0.034, 1.075, -0.074, 0.03, 0.085, 0.026);
      // glutes
      muscle("glutes", S1, s * 0.07, 0.935, -0.07, 0.074, 0.08, 0.05);
      // quads: main belly + outer sweep (vastus lateralis)
      var q = muscle("quads", S1, s * 0.082, 0.71, 0.036, 0.062, 0.165, 0.044);
      q.rotation.z = s * -0.02;
      muscle("quads", S1, s * 0.112, 0.75, 0.008, 0.034, 0.125, 0.048);
      // hamstrings
      muscle("hamstrings", S1, s * 0.084, 0.70, -0.04, 0.06, 0.155, 0.042);
      // calves: two heads, slightly inner-high
      muscle("calves", S1, s * 0.08, 0.37, -0.03, 0.046, 0.115, 0.04);
    });
    // abs: three rows of two plus lower plate
    [1.205, 1.138, 1.07].forEach(function (y, i) {
      [-1, 1].forEach(function (s) { muscle("abs", S1, s * 0.034, y, 0.074 - i * 0.003, 0.033, 0.031, 0.024); });
    });
    muscle("abs", S1, 0, 1.008, 0.066, 0.048, 0.032, 0.022);
    // mid back between shoulder blades
    muscle("mid_back", S1, 0, 1.325, -0.092, 0.056, 0.082, 0.028);

    return { root: root, muscleMeshes: muscleMeshes };
  }

  function createViewer(stage) {
    var THREE = window.THREE;
    var canvas = document.createElement("canvas");
    stage.appendChild(canvas);
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) { return null; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if ("outputEncoding" in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.05;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);

    scene.add(new THREE.HemisphereLight(0xfff6ea, 0xa8957c, 0.5));
    var key = new THREE.DirectionalLight(0xfff1e0, 1.15); key.position.set(1.6, 2.6, 2.4); scene.add(key);
    var fill = new THREE.DirectionalLight(0xe8f1f0, 0.38); fill.position.set(-2.2, 1.2, 1.6); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffffff, 0.55); rim.position.set(-0.8, 2.2, -2.6); scene.add(rim);
    var rim2 = new THREE.DirectionalLight(0xffe2c8, 0.3); rim2.position.set(1.8, 0.8, -2.0); scene.add(rim2);

    var fig = buildFigure(THREE);
    var pivot = new THREE.Group();
    pivot.add(fig.root);
    scene.add(pivot);

    var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.025, 64), new THREE.MeshStandardMaterial({ color: 0xefe3d1, roughness: 0.9 }));
    ped.position.y = -0.012; scene.add(ped);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.006, 10, 80), new THREE.MeshStandardMaterial({ color: 0xc9b79f, roughness: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.001; scene.add(ring);
    var sc = document.createElement("canvas"); sc.width = sc.height = 128;
    var ctx = sc.getContext("2d");
    var grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, "rgba(80,60,40,0.38)"); grd.addColorStop(0.6, "rgba(80,60,40,0.14)"); grd.addColorStop(1, "rgba(80,60,40,0)");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);

    var outlines = [];
    var outlineMat = new THREE.MeshBasicMaterial({ color: 0x0f6b63, side: THREE.BackSide });
    IDS.forEach(function (id) {
      (fig.muscleMeshes[id] || []).forEach(function (m) {
        var o = new THREE.Mesh(m.geometry, outlineMat);
        o.position.copy(m.position); o.rotation.copy(m.rotation);
        o.scale.copy(m.scale);
        o.scale.x += 0.009; o.scale.y += 0.009; o.scale.z += 0.009;
        o.visible = false;
        o.userData.forMuscle = id;
        fig.root.add(o);
        outlines.push(o);
      });
    });

    var v = { renderer: renderer, scene: scene, camera: camera, pivot: pivot, canvas: canvas, stage: stage, meshes: fig.muscleMeshes, outlines: outlines, raf: 0, anim: null, disposed: false, inertia: 0 };
    pivot.rotation.y = S.rotY; pivot.rotation.x = S.rotX;

    function render() { if (!v.disposed) renderer.render(scene, camera); }
    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      var vfov = camera.fov * Math.PI / 180;
      var dist = (2.12 / 2) / Math.tan(vfov / 2);
      var distW = (0.95 / 2) / (Math.tan(vfov / 2) * camera.aspect);
      camera.position.set(0, 0.99, Math.max(dist, distW) + 0.05);
      camera.lookAt(0, 0.88, 0);
      camera.updateProjectionMatrix();
      render();
    }
    v.render = render; v.resize = resize;

    function tick() {
      v.raf = 0;
      if (v.anim) {
        var a = v.anim, t = Math.min(1, (performance.now() - a.t0) / a.dur);
        var e = 1 - Math.pow(1 - t, 3);
        pivot.rotation.y = a.y0 + (a.y1 - a.y0) * e;
        pivot.rotation.x = a.x0 + (a.x1 - a.x0) * e;
        if (t >= 1) { v.anim = null; S.rotY = pivot.rotation.y; S.rotX = pivot.rotation.x; updateSideTag(); }
      }
      if (v.inertia) {
        pivot.rotation.y += v.inertia;
        v.inertia *= 0.92;
        if (Math.abs(v.inertia) < 0.0008) { v.inertia = 0; S.rotY = pivot.rotation.y; }
      }
      render();
      if (v.anim || v.inertia) v.raf = requestAnimationFrame(tick);
    }
    v.kick = function () { if (!v.raf && !v.disposed) v.raf = requestAnimationFrame(tick); };
    v.animateTo = function (y, x) {
      var y0 = pivot.rotation.y;
      var dy = y - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.inertia = 0;
      v.anim = { t0: performance.now(), dur: 520, y0: y0, y1: y0 + dy, x0: pivot.rotation.x, x1: x };
      v.kick();
    };

    var ray = new THREE.Raycaster();
    var pickables = [];
    IDS.forEach(function (id) { (fig.muscleMeshes[id] || []).forEach(function (m) { pickables.push(m); }); });
    var down = null;
    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY, ry: pivot.rotation.y, rx: pivot.rotation.x, moved: false, id: e.pointerId, lastX: e.clientX, lastT: performance.now(), vx: 0, type: e.pointerType, decided: e.pointerType === "mouse" };
      v.anim = null; v.inertia = 0;
      if (e.pointerType === "mouse") { try { canvas.setPointerCapture(e.pointerId); } catch (x) {} }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!down || e.pointerId !== down.id) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 7) down.moved = true;
      if (!down.moved) return;
      if (!down.decided) {
        if (Math.abs(dy) > Math.abs(dx) * 1.2) { down = null; return; }
        down.decided = true;
        try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
      }
      pivot.rotation.y = down.ry + dx * 0.011;
      if (down.type === "mouse") pivot.rotation.x = Math.max(-0.45, Math.min(0.45, down.rx + dy * 0.006));
      var now = performance.now();
      down.vx = (e.clientX - down.lastX) * 0.011 / Math.max(1, now - down.lastT) * 16;
      down.lastX = e.clientX; down.lastT = now;
      render(); updateSideTag();
    });
    function endDrag(e) {
      if (!down || e.pointerId !== down.id) return;
      var d = down; down = null;
      if (!d.moved) {
        var rect = canvas.getBoundingClientRect();
        var nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        var ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
        var hits = ray.intersectObjects(pickables, false);
        if (hits.length) selectMuscle(hits[0].object.userData.muscle, true);
        return;
      }
      S.rotY = pivot.rotation.y; S.rotX = pivot.rotation.x;
      if (d.decided && Math.abs(d.vx) > 0.002 && performance.now() - d.lastT < 80) { v.inertia = d.vx; v.kick(); }
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", function () { down = null; S.rotY = pivot.rotation.y; S.rotX = pivot.rotation.x; });

    v.ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (v.ro) v.ro.observe(stage);
    resize();
    v.dispose = function () {
      v.disposed = true;
      if (v.raf) cancelAnimationFrame(v.raf);
      if (v.ro) v.ro.disconnect();
      renderer.dispose();
    };
    return v;
  }

  function applyShading() {
    if (!viewer) return;
    IDS.forEach(function (id) {
      var b = S.recency ? bucket(id) : "stone";
      var col = COLORS[b];
      (viewer.meshes[id] || []).forEach(function (m) {
        m.material.color.setHex(col);
        m.material.emissive.setHex(id === S.selected ? 0x1d6f66 : 0x000000);
        m.material.emissiveIntensity = id === S.selected ? 0.22 : 0;
      });
    });
    viewer.outlines.forEach(function (o) { o.visible = o.userData.forMuscle === S.selected; });
    viewer.render();
  }

  function updateSideTag() {
    if (!wrap || !viewer) return;
    var tag = wrap.querySelector(".m3-sidetag");
    if (!tag) return;
    var y = viewer.pivot.rotation.y % (Math.PI * 2); if (y < 0) y += Math.PI * 2;
    tag.textContent = Math.cos(y) >= 0 ? "Front" : "Back";
  }

  function modeSwitchHTML() {
    return '<div class="seg m3-mode" role="tablist" aria-label="Workout view">' +
      '<button role="tab" data-m3mode="sessions" class="' + (S.mode === "sessions" ? "on" : "") + '" aria-selected="' + (S.mode === "sessions") + '">Sessions</button>' +
      '<button role="tab" data-m3mode="guide" class="' + (S.mode === "guide" ? "on" : "") + '" aria-selected="' + (S.mode === "guide") + '">3D Muscle Guide</button>' +
      "</div>";
  }
  function legendHTML() {
    return '<div class="m3-legend' + (S.recency ? "" : " off") + '">' +
      '<span><i style="background:' + CSS_COLORS.recent + '"></i>0–2 days ago</span>' +
      '<span><i style="background:' + CSS_COLORS.mid + '"></i>3–4 days</span>' +
      '<span><i style="background:' + CSS_COLORS.old + '"></i>5–7 days</span>' +
      '<span><i style="background:' + CSS_COLORS.stone + '"></i>Fresh</span>' +
      '<span><i style="background:' + CSS_COLORS.stone + ';box-shadow:0 0 0 2px #0F6B63"></i>Selected</span>' +
      "</div>";
  }
  function pillsHTML() {
    return '<div class="m3-pills" role="listbox" aria-label="Muscles">' + MUSCLES.map(function (m) {
      var b = S.recency ? bucket(m.id) : "stone";
      return '<button class="m3-pill' + (m.id === S.selected ? " on" : "") + '" data-m3muscle="' + m.id + '" role="option" aria-selected="' + (m.id === S.selected) + '"><i style="background:' + CSS_COLORS[b] + '"></i>' + esc(m.label) + "</button>";
    }).join("") + "</div>";
  }
  function badgeHTML(id) {
    var r = recencyMap[id];
    var b = bucket(id);
    if (!r) return '<div class="m3-badge"><span class="dot" style="background:' + CSS_COLORS.stone + '"></span>Fresh (not logged in last 7 days)</div>';
    return '<div class="m3-badge"><span class="dot" style="background:' + CSS_COLORS[b] + '"></span>Last trained: <b>' + esc(fmtShort(r.date)) + "</b> (" + esc(r.title) + ")</div>";
  }
  function listOf(x) { if (x == null) return []; return Array.isArray(x) ? x : [x]; }
  function equipOf(it) { return listOf(it.equipment).map(String); }
  function detailHTML() {
    var id = S.selected, info = muscleInfo(id), gm = guideMuscle(id);
    var label = info.label;
    var side = info.side;
    var sideTxt = side === "both" ? "Front & back" : side === "back" ? "Back" : "Front";
    var h = '<div class="m3-detail" id="m3detail"><div class="m3-dhead"><h3>' + esc(label) + '</h3><span class="m3-side">' + esc(sideTxt) + "</span></div>";
    h += badgeHTML(id);
    var splits = gm ? listOf(gm.splitDays || gm.splitTags) : [];
    if (splits.length) h += '<div class="m3-split">Split: ' + esc(splits.map(function (x) { return String(x).replace(/_/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }).join(", ")) + "</div>";
    if (gm && gm.id && gm.id !== id) h += '<div class="m3-split">From the ' + esc(gm.name || gm.label || gm.id) + " library</div>";
    if (guideState === "missing") {
      h += '<div class="m3-empty">The exercise, warm-up and stretch library hasn’t been added yet.</div></div>';
      return h;
    }
    if (guideState !== "ok") { h += '<div class="m3-empty">Loading guide…</div></div>'; return h; }
    var subs = [["exercises", "Exercises"], ["warmups", "Warm-ups"], ["stretches", "Stretches"]];
    h += '<div class="m3-sub" role="tablist">' + subs.map(function (s) { return '<button role="tab" data-m3sub="' + s[0] + '" class="' + (S.sub === s[0] ? "on" : "") + '">' + s[1] + "</button>"; }).join("") + "</div>";
    var eq = ["All"].concat(guide.__equipment || []);
    h += '<div class="m3-equip">' + eq.map(function (e) { return '<button data-m3equip="' + esc(e) + '" class="' + (S.equip === e ? "on" : "") + '">' + esc(e === "All" ? e : e.charAt(0).toUpperCase() + e.slice(1)) + "</button>"; }).join("") + "</div>";
    var items = gm ? listOf(gm[S.sub]) : [];
    var filtered = items.filter(function (it) {
      if (S.equip !== "All" && !equipOf(it).some(function (e) { return e.toLowerCase() === S.equip.toLowerCase(); })) return false;
      if (S.shoulder && it.shoulderFriendly !== true) return false;
      return true;
    });
    h += '<div class="m3-shoulderrow"><button class="m3-shoulder' + (S.shoulder ? " on" : "") + '" data-m3shoulder="1" aria-pressed="' + S.shoulder + '">' + (S.shoulder ? "✓ " : "") + "Shoulder-friendly only</button>" +
      '<span class="m3-count">' + filtered.length + " of " + items.length + "</span></div>";
    if (!filtered.length) h += '<div class="m3-empty">' + (items.length ? "Nothing matches these filters." : "No entries for this muscle yet.") + "</div>";
    h += '<div class="m3-items">' + filtered.map(function (it) {
      var s = '<div class="m3-item"><div class="m3-iname">' + esc(it.name) + '</div><div class="m3-imeta">';
      equipOf(it).forEach(function (e) { s += '<span class="m3-tag">' + esc(e.charAt(0).toUpperCase() + e.slice(1)) + "</span>"; });
      var sr = it.setsReps || it.duration || it.defaultPrescription;
      if (sr) s += '<span class="m3-tag sr">' + esc(sr) + "</span>";
      if (it.shoulderFriendly === true) s += '<span class="m3-tag ok">Shoulder-friendly</span>';
      else if (it.shoulderFriendly === false) s += '<span class="m3-tag care">Go easy on shoulder</span>';
      s += "</div>";
      if (it.shoulderNote) s += '<div class="m3-note">' + esc(it.shoulderNote) + "</div>";
      var cues = listOf(it.cues || it.cue);
      if (cues.length) s += '<ul class="m3-cues">' + cues.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>";
      return s + "</div>";
    }).join("") + "</div></div>";
    return h;
  }

  function guideHTML() {
    return '<div class="m3-card">' +
      '<div class="m3-top"><div class="m3-tophint">Drag to rotate · tap a muscle</div>' +
      '<button class="m3-toggle" data-m3recency="1" aria-pressed="' + S.recency + '"><span class="m3-sw"></span>7-Day Recency</button></div>' +
      '<div class="m3-stage"><div class="m3-views"><button data-m3view="front">Front</button><button data-m3view="back">Back</button><button data-m3view="reset">Reset</button></div><div class="m3-sidetag">Front</div></div>' +
      legendHTML() + pillsHTML() + "</div>" + detailHTML();
  }

  function refreshGuideParts() {
    if (!wrap) return;
    var card = wrap.querySelector(".m3-card");
    if (!card) return;
    var lg = card.querySelector(".m3-legend"); if (lg) lg.outerHTML = legendHTML();
    var pl = card.querySelector(".m3-pills");
    if (pl) { var sl = pl.scrollLeft; pl.outerHTML = pillsHTML(); card.querySelector(".m3-pills").scrollLeft = sl; }
    var tg = card.querySelector(".m3-toggle"); if (tg) tg.setAttribute("aria-pressed", String(S.recency));
    var dt = wrap.querySelector(".m3-detail"); if (dt) dt.outerHTML = detailHTML();
    bindGuide();
    applyShading();
  }

  function selectMuscle(id, scrollPill) {
    if (IDS.indexOf(id) < 0) return;
    S.selected = id;
    refreshGuideParts();
    if (scrollPill && wrap) {
      var p = wrap.querySelector('.m3-pill[data-m3muscle="' + id + '"]');
      if (p && p.scrollIntoView) p.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }

  function bindGuide() {
    if (!wrap) return;
    wrap.querySelectorAll("[data-m3muscle]").forEach(function (b) { b.onclick = function () { selectMuscle(b.dataset.m3muscle, false); }; });
    wrap.querySelectorAll("[data-m3sub]").forEach(function (b) { b.onclick = function () { S.sub = b.dataset.m3sub; refreshGuideParts(); }; });
    wrap.querySelectorAll("[data-m3equip]").forEach(function (b) { b.onclick = function () { S.equip = b.dataset.m3equip; refreshGuideParts(); }; });
    var sh = wrap.querySelector("[data-m3shoulder]"); if (sh) sh.onclick = function () { S.shoulder = !S.shoulder; refreshGuideParts(); };
  }

  function mountViewer() {
    var stage = wrap && wrap.querySelector(".m3-stage");
    if (!stage) return;
    if (viewer) { viewer.dispose(); viewer = null; }
    if (!window.THREE) { stage.insertAdjacentHTML("beforeend", '<div class="m3-fallback">3D view could not load.</div>'); return; }
    viewer = createViewer(stage);
    if (!viewer) { stage.insertAdjacentHTML("beforeend", '<div class="m3-fallback">3D isn’t available on this device. Use the muscle buttons below.</div>'); return; }
    applyShading();
    updateSideTag();
    stage.querySelectorAll("[data-m3view]").forEach(function (b) {
      b.onclick = function () {
        var vv = b.dataset.m3view;
        if (vv === "front" || vv === "reset") viewer.animateTo(0, 0);
        else if (vv === "back") viewer.animateTo(Math.PI, 0);
      };
    });
  }

  function setMode(mode) {
    S.mode = mode;
    var tab = document.getElementById("tab-workout");
    tab.querySelectorAll("[data-m3mode]").forEach(function (b) {
      var on = b.dataset.m3mode === mode;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    });
    sessionsNodes.forEach(function (n) { n.hidden = mode !== "sessions"; });
    if (!wrap) return;
    wrap.hidden = mode !== "guide";
    if (mode === "guide") {
      if (!wrap.firstChild) {
        wrap.innerHTML = guideHTML();
        bindGuide();
        mountViewer();
        Promise.all([loadHealth().catch(function () { return null; }), loadGuide()]).then(function () {
          computeRecency();
          refreshGuideParts();
        });
      } else if (viewer) {
        viewer.resize();
      }
    }
  }

  function onRender(tab) {
    if (tab !== "workout") return;
    var el = document.getElementById("tab-workout");
    if (!el || el.querySelector(".m3-mode")) return;
    var head = el.querySelector(".chead");
    var tmp = document.createElement("div");
    tmp.innerHTML = modeSwitchHTML();
    var sw = tmp.firstChild;
    if (head && head.nextSibling) el.insertBefore(sw, head.nextSibling); else el.appendChild(sw);
    sessionsNodes = Array.prototype.filter.call(el.children, function (n) { return n !== sw && n !== head; });
    wrap = document.createElement("div");
    wrap.className = "m3-wrap";
    wrap.hidden = true;
    el.appendChild(wrap);
    viewer = null;
    sw.querySelectorAll("[data-m3mode]").forEach(function (b) { b.onclick = function () { setMode(b.dataset.m3mode); }; });
    if (S.mode === "guide") setMode("guide");
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-m3recency]");
    if (!t) return;
    S.recency = !S.recency;
    refreshGuideParts();
  });

  window.MuscleGuide = {
    onRender: onRender,
    state: S,
    recency: function () { return recencyMap; },
    select: selectMuscle,
    setMode: setMode,
    debug: function () { return { viewer: viewer, guideState: guideState, recencyMap: recencyMap }; }
  };

  var wt = document.getElementById("tab-workout");
  if (wt && wt.children.length) onRender("workout");
})();
