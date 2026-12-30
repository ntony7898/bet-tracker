/* 3D Muscle Guide for the Workout tab of Tony's Health app.
   Original app code. The body mesh (models/muscle-body.glb) is adapted from human-muscle-rig and BodyParts3D,
   CC BY 4.0; see models/ATTRIBUTION.txt.
   Adds a Sessions | 3D Muscle Guide switch to #tab-workout, a rotatable anatomical figure with 17 tappable muscle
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
    stone: 0x7e1f1e,
    ctx: 0x6e1d1c,
    base: 0x4a433f,
    recent: 0xc4741f,
    mid: 0xb59c72,
    old: 0x8e6a66,
    selected: 0xff3a20,
    glow: 0xff2a10
  };
  var GLOW = { stone: 0, recent: 0.03, mid: 0, old: 0 };
  var CSS_COLORS = { stone: "#8A2624", recent: "#CF7F2E", mid: "#C0A880", old: "#9A7570", selected: "#FF4A2E" };

  var S = { mode: "sessions", guideView: "workouts", day: null, ex: null, focus: null, selected: "chest", recency: true, sub: "exercises", equip: "All", shoulder: false, rotY: 0, rotX: 0 };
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
  // Running (whole words only, so "crunch" does not match).
  var RUNNING_ITEM = /\b(?:run|runs|running|5k)\b/i;
  var RUNNING_MUSCLES = ["quads", "hamstrings", "glutes", "calves"];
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
        if (RUNNING_ITEM.test(cleanText(it.name))) RUNNING_MUSCLES.forEach(function (id) { h[id] = true; });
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

  // ---- Anatomical figure: models/muscle-body.glb (adapted from human-muscle-rig / BodyParts3D, CC BY 4.0) ----
  var modelPromise = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("load " + src)); };
      document.head.appendChild(s);
    });
  }
  function loadModel() {
    if (modelPromise) return modelPromise;
    var THREE = window.THREE;
    var ready = THREE.GLTFLoader ? Promise.resolve() : loadScript("vendor/GLTFLoader.js?v=r149");
    modelPromise = ready.then(function () {
      var loader = new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
      return new Promise(function (res, rej) { loader.load("models/muscle-body.glb?v=1", res, undefined, rej); });
    }).catch(function (e) { modelPromise = null; throw e; });
    return modelPromise;
  }

  function lin(hex) { return new window.THREE.Color(hex).convertSRGBToLinear(); }

  function muscleMaterial(THREE, src, hex, glow) {
    var m = new THREE.MeshStandardMaterial({
      color: lin(hex), map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap,
      roughness: 1.0, metalness: 0, vertexColors: true, emissive: new THREE.Color(0x000000), emissiveIntensity: 0
    });
    m.normalScale.set(0.9, -0.9);
    m.envMapIntensity = 0.18;
    m.userData.u = { uGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(1, 0.3, 0.15) } };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uGlow = m.userData.u.uGlow; sh.uniforms.uGlowCol = m.userData.u.uGlowCol;
      sh.fragmentShader = "uniform float uGlow; uniform vec3 uGlowCol;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n" +
        "float mAO = vColor.r; float mF = texture2D(map, vUv).r;\n" +
        "float mFacing = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);\n" +
        "totalEmissiveRadiance = uGlowCol * uGlow * (0.25 + 0.95 * mAO * mAO) * (0.35 + 0.9 * mF * mF) * (0.6 + 0.6 * mFacing);\n");
    };
    return m;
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
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(26, 1, 0.5, 20);

    scene.add(new THREE.HemisphereLight(0xfff1e2, 0x3a2a22, 0.35));
    var key = new THREE.DirectionalLight(0xfff0e0, 1.9); key.position.set(-1.8, 3.0, 2.6); scene.add(key);
    var fill = new THREE.DirectionalLight(0xe6ecf2, 0.4); fill.position.set(2.4, 1.0, 1.8); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffe6cc, 1.8); rim.position.set(1.8, 2.2, -2.4); scene.add(rim);
    var rim2 = new THREE.DirectionalLight(0xffe6cc, 1.3); rim2.position.set(-2.0, 1.4, -2.2); scene.add(rim2);

    var pivot = new THREE.Group();
    scene.add(pivot);

    var sc = document.createElement("canvas"); sc.width = sc.height = 128;
    var ctx = sc.getContext("2d");
    var grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
    grd.addColorStop(0, "rgba(10,6,4,0.75)"); grd.addColorStop(0.45, "rgba(10,6,4,0.35)"); grd.addColorStop(1, "rgba(10,6,4,0)");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001; scene.add(shadow);

    var callout = document.createElement("div");
    callout.className = "m3-callout"; callout.setAttribute("aria-hidden", "true");
    callout.innerHTML = '<svg><polyline points=""/><circle r="3.2"/></svg><span></span>';
    stage.appendChild(callout);
    var cLine = callout.querySelector("polyline"), cDot = callout.querySelector("circle"), cLab = callout.querySelector("span");
    var status = document.createElement("div");
    status.className = "m3-status"; status.textContent = "Loading 3D body…";
    stage.appendChild(status);

    var v = { renderer: renderer, scene: scene, camera: camera, pivot: pivot, canvas: canvas, stage: stage, meshes: {}, mats: {}, anchors: {}, raf: 0, anim: null, disposed: false, inertia: 0, loaded: false, error: null };
    pivot.rotation.y = S.rotY; pivot.rotation.x = S.rotX;
    var tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3();

    function placeCallout() {
      var an = v.calloutHide ? null : v.anchors[v.calloutId || S.selected];
      if (!an) { callout.style.display = "none"; return; }
      var w = stage.clientWidth, h = stage.clientHeight, best = null, bs = -9;
      pivot.updateMatrixWorld();
      an.forEach(function (a) {
        tmpN.copy(a.n).transformDirection(pivot.matrixWorld);
        tmpV.copy(a.p).applyMatrix4(pivot.matrixWorld).project(camera);
        var score = tmpN.z + tmpV.x * 0.15;
        if (score > bs) { bs = score; best = { x: (tmpV.x + 1) / 2 * w, y: (1 - tmpV.y) / 2 * h, z: tmpN.z }; }
      });
      if (!best || best.z < 0.25) { callout.style.display = "none"; return; }
      callout.style.display = "";
      var label = v.calloutLabel || muscleInfo(S.selected).label;
      if (cLab.textContent !== label) cLab.textContent = label;
      var lw = cLab.offsetWidth;
      var right = best.x >= w / 2 - 4;
      var ly = Math.max(40, Math.min(h - 56, best.y - 26));
      var lx = right ? w - 10 - lw : 10;
      var ex = right ? lx - 5 : lx + lw + 5;
      var kx = right ? Math.max(best.x + 6, ex - 14) : Math.min(best.x - 6, ex + 14);
      cDot.setAttribute("cx", best.x.toFixed(1)); cDot.setAttribute("cy", best.y.toFixed(1));
      cLine.setAttribute("points", best.x.toFixed(1) + "," + best.y.toFixed(1) + " " + kx.toFixed(1) + "," + ly.toFixed(1) + " " + ex.toFixed(1) + "," + ly.toFixed(1));
      cLab.style.transform = "translate(" + lx.toFixed(1) + "px," + (ly - 9).toFixed(1) + "px)";
    }

    function render() { if (!v.disposed) { renderer.render(scene, camera); placeCallout(); } }
    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      var t = Math.tan(camera.fov * Math.PI / 360);
      var dist = Math.max(1.0 / t, 0.46 / (t * camera.aspect));
      camera.position.set(0, 0.92, dist);
      camera.lookAt(0, 0.80, 0);
      camera.updateProjectionMatrix();
      render();
    }
    v.render = render; v.resize = resize;

    var ray = new THREE.Raycaster();
    var pickables = [];
    function findAnchors(id, mesh) {
      var pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal;
      var info = muscleInfo(id), out = [];
      var dirs = info.side === "both" ? [1, -1] : [info.side === "back" ? -1 : 1];
      var step = Math.max(1, Math.floor(pos.count / 1500));
      dirs.forEach(function (dz) {
        [1, -1].forEach(function (sx) {
          var c = new THREE.Vector3(), n = 0, pts = [], i, p = new THREE.Vector3(), q = new THREE.Vector3();
          for (i = 0; i < pos.count; i += step) {
            p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            q.fromBufferAttribute(nor, i);
            if (p.x * sx > 0 && q.z * dz > 0.35) { c.add(p); n++; pts.push(p.clone()); }
          }
          if (!n) return;
          c.multiplyScalar(1 / n);
          pts.sort(function (a, b) { return a.distanceToSquared(c) - b.distanceToSquared(c); });
          var dir = new THREE.Vector3(0, 0, dz);
          if (id === "side_delts") dir.set(sx * 0.8, 0, 0.6).normalize();
          for (i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 60))) {
            ray.set(pts[i].clone().addScaledVector(dir, 1), dir.clone().negate());
            var hs = ray.intersectObjects(pickables, false);
            if (hs.length && hs[0].object.userData.muscle === id) { out.push({ p: hs[0].point.clone(), n: dir }); return; }
          }
        });
      });
      return out;
    }
    v.anchorsFor = function (id) {
      if (!v.anchors[id] && v.meshes[id]) {
        var ry = pivot.rotation.y, rx = pivot.rotation.x;
        pivot.rotation.set(0, 0, 0); pivot.updateMatrixWorld(true);
        v.anchors[id] = findAnchors(id, v.meshes[id][0]);
        pivot.rotation.set(rx, ry, 0); pivot.updateMatrixWorld(true);
      }
      return v.anchors[id];
    };

    loadModel().then(function (gltf) {
      if (v.disposed) return;
      var pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      pm.dispose();
      var root = gltf.scene.clone(true);
      root.traverse(function (o) {
        if (!o.isMesh) return;
        var id = o.name;
        if (id === "slate") {
          o.material = new THREE.MeshStandardMaterial({ color: lin(COLORS.base), roughness: 0.72, metalness: 0, vertexColors: true, envMapIntensity: 0.2 });
        } else {
          o.material = muscleMaterial(THREE, o.material, COLORS.stone);
          if (IDS.indexOf(id) >= 0) { o.userData.muscle = id; v.meshes[id] = [o]; v.mats[id] = o.material; }
          else { o.material.color.copy(lin(COLORS.ctx)); }
        }
        pickables.push(o);
      });
      pivot.add(root);
      v.loaded = true;
      status.remove();
      applyShading();
    }).catch(function (e) {
      v.error = String(e && e.message || e);
      status.textContent = "The 3D body didn’t load. Use the muscle buttons below, or reopen the app to retry.";
    });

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
      if (down.type === "mouse") pivot.rotation.x = Math.max(-0.3, Math.min(0.3, down.rx + dy * 0.006));
      var now = performance.now();
      down.vx = (e.clientX - down.lastX) * 0.011 / Math.max(1, now - down.lastT) * 16;
      down.lastX = e.clientX; down.lastT = now;
      render(); updateSideTag();
    });
    v.pick = function (cx, cy) {
      var rect = canvas.getBoundingClientRect();
      var offs = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]];
      for (var i = 0; i < offs.length; i++) {
        var nx = ((cx + offs[i][0] - rect.left) / rect.width) * 2 - 1;
        var ny = -((cy + offs[i][1] - rect.top) / rect.height) * 2 + 1;
        ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
        var hits = ray.intersectObjects(pickables, false);
        if (hits.length && hits[0].object.userData.muscle) return hits[0].object.userData.muscle;
        if (i === 0 && hits.length && hits[0].object.name === "slate") return null;
      }
      return null;
    };
    function endDrag(e) {
      if (!down || e.pointerId !== down.id) return;
      var d = down; down = null;
      if (!d.moved) {
        var hit = v.pick(e.clientX, e.clientY);
        if (hit) { if (inWorkouts()) tapWorkoutMuscle(hit); else selectMuscle(hit, true); }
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
    if (!viewer || !viewer.loaded) return;
    if (inWorkouts()) return applyWorkoutShading();
    viewer.calloutId = null; viewer.calloutLabel = null; viewer.calloutHide = false;
    IDS.forEach(function (id) {
      var m = viewer.mats[id];
      if (!m) return;
      var b = S.recency ? bucket(id) : "stone";
      var sel = id === S.selected;
      m.color.copy(lin(sel ? COLORS.selected : COLORS[b]));
      m.userData.u.uGlow.value = sel ? 0.7 : GLOW[b];
      m.userData.u.uGlowCol.value.copy(lin(sel ? COLORS.glow : COLORS[b]));
      m.userData.state = sel ? "selected" : b;
    });
    viewer.anchorsFor(S.selected);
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
      '<span><i class="m3-selkey" style="background:' + CSS_COLORS.selected + '"></i>Selected</span>' +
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
    return subSwitchHTML() + '<div class="m3-lib"' + (S.guideView === "library" ? "" : " hidden") + '>' + libraryHTML() + "</div>" +
      '<div class="m3-wk"' + (S.guideView === "workouts" ? "" : " hidden") + ">" + workoutsHTML() + "</div>";
  }
  function subSwitchHTML() {
    return '<div class="seg m3-submode" role="tablist" aria-label="3D Muscle Guide view">' +
      '<button role="tab" data-m3subview="workouts" class="' + (S.guideView === "workouts" ? "on" : "") + '" aria-selected="' + (S.guideView === "workouts") + '">My Workouts</button>' +
      '<button role="tab" data-m3subview="library" class="' + (S.guideView === "library" ? "on" : "") + '" aria-selected="' + (S.guideView === "library") + '">Muscle Library</button>' +
      "</div>";
  }
  function libraryHTML() {
    return '<div class="m3-card">' +
      '<div class="m3-top"><div class="m3-tophint">Drag to rotate · tap a muscle</div>' +
      '<button class="m3-toggle" data-m3recency="1" aria-pressed="' + S.recency + '"><span class="m3-sw"></span>7-Day Recency</button></div>' +
      '<div class="m3-libstagehost"><div class="m3-stage"><div class="m3-views"><button data-m3view="front">Front</button><button data-m3view="back">Back</button><button data-m3view="reset">Reset</button></div><div class="m3-sidetag">Front</div></div></div>' +
      legendHTML() + pillsHTML() + "</div>" + detailHTML() +
      '<p class="m3-credit">3D body adapted from <a href="https://github.com/robin38n/human-muscle-rig" target="_blank" rel="noopener">human-muscle-rig</a> © 2026 Robin Neubauer, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Adapted from <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" target="_blank" rel="noopener">BodyParts3D</a>, © The Database Center for Life Science licensed under CC Attribution 4.0 International. <a href="models/ATTRIBUTION.txt" target="_blank" rel="noopener">Changes made</a></p>';
  }

  function refreshGuideParts() {
    if (!wrap) return;
    refreshWorkouts();
    var card = wrap.querySelector(".m3-lib .m3-card");
    if (!card) { applyShading(); return; }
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
    wrap.querySelectorAll("[data-m3muscle]").forEach(function (b) { b.onclick = function () {
      var id = b.dataset.m3muscle; selectMuscle(id, false);
      var side = muscleInfo(id).side;
      if (viewer && side !== "both") {
        var facing = Math.cos(viewer.anim ? viewer.anim.y1 : viewer.pivot.rotation.y) >= 0 ? "front" : "back";
        if (facing !== side) viewer.animateTo(side === "back" ? Math.PI : 0, 0);
      }
    }; });
    wrap.querySelectorAll("[data-m3sub]").forEach(function (b) { b.onclick = function () { S.sub = b.dataset.m3sub; refreshGuideParts(); }; });
    wrap.querySelectorAll("[data-m3equip]").forEach(function (b) { b.onclick = function () { S.equip = b.dataset.m3equip; refreshGuideParts(); }; });
    var sh = wrap.querySelector("[data-m3shoulder]"); if (sh) sh.onclick = function () { S.shoulder = !S.shoulder; refreshGuideParts(); };
  }

  function stageHost() {
    if (!wrap) return null;
    return S.guideView === "workouts" ? wrap.querySelector(".m3-wkstagehost") : wrap.querySelector(".m3-libstagehost");
  }
  function placeStage() {
    var stage = wrap && wrap.querySelector(".m3-stage");
    var host = stageHost();
    if (stage && host && stage.parentNode !== host) host.appendChild(stage);
    if (viewer && stage) viewer.resize();
  }
  function mountViewer() {
    var stage = wrap && wrap.querySelector(".m3-stage");
    if (!stage) return;
    var host = stageHost();
    if (host && stage.parentNode !== host) host.appendChild(stage);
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
    tab.querySelectorAll(".m3-v3d").forEach(function (n) { n.hidden = mode !== "sessions"; });
    if (!wrap) return;
    wrap.hidden = mode !== "guide";
    if (mode === "guide") {
      if (!wrap.firstChild) {
        wrap.innerHTML = guideHTML();
        bindGuide();
        mountViewer();
        Promise.all([loadHealth().catch(function () { return null; }), loadGuide()]).then(function () {
          computeRecency();
          buildWorkoutDays();
          refreshGuideParts();
          if (pendingDay) { var pd = pendingDay; pendingDay = null; openWorkoutDay(pd, false); }
          else if (inWorkouts()) rotateForWorkout(false);
        });
      } else if (viewer) {
        viewer.resize();
        if (pendingDay) { var pd2 = pendingDay; pendingDay = null; openWorkoutDay(pd2, false); }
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
    injectSessionButtons();
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-m3recency]");
    if (!t) return;
    S.recency = !S.recency;
    refreshGuideParts();
  });


  // ================= My Workouts: per-day logged workouts + per-exercise 3D muscle view =================
  // Reads data/health.json at runtime, so every nightly update shows up automatically.
  var workoutDays = [];      // newest first: { date, title, duration, burn, notes, groups: [...] }
  var pendingDay = null;
  var DAYS_BUILT = false;

  function inWorkouts() { return S.mode === "guide" && S.guideView === "workouts"; }

  // Cardio / recovery items are listed but never shade muscles.
  var CARDIO_ITEM = /^(sauna|.*incline walk|.*treadmill.*walk|walk|warm-?up.*walk)$/i;
  var SPORT_ITEM = /\b(golf|pickleball|tennis|basketball|soccer|run|running|jog|cycling|bike|swim|hike|hiking)\b/i;
  var RECOVERY_ITEM = /sauna|stretch|foam roll|mobility/i;
  // Extra exercise -> muscle rules for logged gym movements (checked in addition to Hank's matchKeywords).
  // Each rule: pattern on the cleaned exercise name, muscles to add, muscles to remove.
  var EXTRA_RULES = [
    { re: /\bdb curls?\b|\bdumbbell curls?\b|\bstanding (db |dumbbell )?curls?\b|\bcurls?\b/i, unless: /leg curls?|forearm|wrist|nordic|hamstring/i, add: ["biceps"] },
    { re: /hammer curls?/i, add: ["biceps", "forearms"] },
    { re: /forearm/i, add: ["forearms"], remove: ["biceps"] },
    { re: /leg curls?/i, add: ["hamstrings"], remove: ["biceps"] },
    { re: /straight[- ]arm pulldown/i, add: ["lats"], remove: ["triceps"] },
    { re: /reverse crunch|dead ?bugs?|plank|flutter kicks?|heel taps?|knee raises?|leg raises?/i, add: ["abs"] },
    { re: /heel taps?/i, add: ["obliques"] },
    { re: /glute bridge|hip thrust/i, add: ["glutes", "hamstrings"] },
    { re: /romanian deadlift|\brdl\b/i, add: ["hamstrings", "glutes", "lower_back"] },
    { re: /bulgarian|split squat/i, add: ["quads", "glutes"] },
    { re: /leg press/i, add: ["quads", "glutes"] },
    { re: /face pulls?/i, add: ["rear_delts", "mid_back", "traps"] },
    { re: /lateral raises?/i, add: ["side_delts"] },
    { re: /shoulder press|overhead press/i, add: ["front_delts", "side_delts", "triceps"] },
    { re: /triceps extension|overhead extension/i, add: ["triceps"] },
    { re: /rope pushdowns?|pushdowns?/i, add: ["triceps"] },
    { re: /neutral[- ]grip (db |dumbbell )?bench|(db |dumbbell |barbell )?bench press/i, add: ["chest", "triceps"] },
    { re: /slight[- ]incline press|incline (db |dumbbell )?press/i, add: ["chest", "front_delts"] },
    { re: /pec fly|chest fly/i, add: ["chest"] },
    { re: /calf raises?|calves/i, add: ["calves"] },
    { re: /single[- ]arm (db |dumbbell )?row|seated cable row/i, add: ["lats", "mid_back", "biceps"] },
    { re: /lat pulldown/i, add: ["lats", "biceps"] },
    // "Neutral-grip DB bench" is a grip style, not forearm work.
    { re: /grip/i, unless: /forearm|wrist|farmer|hammer|dead hang|carry/i, remove: ["forearms"] }
  ];

  function isSkippedItem(it) { return /^\s*(skipped|none)\b/i.test(String(it && it.detail || "")); }
  function itemKind(it) {
    var name = String(it && it.name || "").trim();
    if (isSkippedItem(it)) return "skipped";
    if (RECOVERY_ITEM.test(name)) return "recovery";
    if (CARDIO_ITEM.test(name) || /^warm-?up\b/i.test(name)) return "cardio";
    if (SPORT_ITEM.test(name)) return "sport";
    return "strength";
  }
  // Muscles worked by one logged exercise (name only; details, titles and notes are never matched).
  function exerciseMuscles(it) {
    var kind = itemKind(it);
    if (kind === "skipped" || kind === "recovery" || kind === "cardio") return [];
    var name = cleanText(it.name);
    if (RUNNING_ITEM.test(name)) return IDS.filter(function (id) { return RUNNING_MUSCLES.indexOf(id) >= 0; });
    var hits = musclesInText(name, false);
    EXTRA_RULES.forEach(function (r) {
      if (!r.re.test(name)) return;
      if (r.unless && r.unless.test(name)) return;
      (r.add || []).forEach(function (id) { hits[id] = true; });
      (r.remove || []).forEach(function (id) { delete hits[id]; });
    });
    if (kind === "sport" && !Object.keys(hits).length) return [];
    return IDS.filter(function (id) { return hits[id]; });
  }
  function baseExerciseName(name) {
    return String(name || "").replace(/[,\s]*[-–]?\s*\bset\s*#?\s*\d+\s*$/i, "").replace(/[,\s]+$/, "").trim() || String(name || "");
  }
  function setNumber(name) { var m = String(name || "").match(/\bset\s*#?\s*(\d+)\s*$/i); return m ? Number(m[1]) : null; }

  function buildWorkoutDays() {
    workoutDays = [];
    DAYS_BUILT = true;
    if (!health || !Array.isArray(health.days)) return workoutDays;
    health.days.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).forEach(function (d) {
      var w = d.workout;
      if (!w || w.status !== "done") return;
      var items = Array.isArray(w.items) ? w.items : [];
      var groups = [];
      items.forEach(function (it, idx) {
        if (!it) return;
        var base = baseExerciseName(it.name);
        var last = groups[groups.length - 1];
        var entry = { name: it.name || "", detail: it.detail == null ? "" : String(it.detail), set: setNumber(it.name), idx: idx };
        if (last && last.key === base.toLowerCase() && last.kind === itemKind(it)) { last.sets.push(entry); return; }
        groups.push({ key: base.toLowerCase(), name: base, kind: itemKind(it), sets: [entry], muscles: exerciseMuscles(it), first: it });
      });
      var dayMuscles = {};
      groups.forEach(function (g) { g.muscles.forEach(function (id) { dayMuscles[id] = true; }); });
      workoutDays.push({
        date: d.date, title: w.title || "Workout", duration: w.duration || null, burn: w.burn || null,
        notes: Array.isArray(w.notes) ? w.notes : [], groups: groups,
        muscles: IDS.filter(function (id) { return dayMuscles[id]; })
      });
    });
    if (!S.day || !workoutDays.some(function (x) { return x.date === S.day; })) { S.day = workoutDays.length ? workoutDays[0].date : null; S.ex = null; }
    return workoutDays;
  }
  function currentDay() {
    if (!DAYS_BUILT) buildWorkoutDays();
    for (var i = 0; i < workoutDays.length; i++) if (workoutDays[i].date === S.day) return workoutDays[i];
    return workoutDays[0] || null;
  }
  function dayIndex() { var d = currentDay(); return d ? workoutDays.indexOf(d) : -1; }
  function fmtMDShort(iso) { var d = parseDate(iso); return MON[d.getMonth()] + " " + d.getDate(); }

  // Which muscles glow right now, and which one gets the pointer label.
  function workoutHighlight() {
    var d = currentDay();
    if (!d) return { ids: [], label: null, anchor: null, ex: null };
    var g = S.ex != null ? d.groups[S.ex] : null;
    if (g && S.ex >= d.groups.length) { g = null; S.ex = null; }
    var ids = g ? g.muscles.slice() : d.muscles.slice();
    var anchor = null;
    if (S.focus && ids.indexOf(S.focus) >= 0) anchor = S.focus;
    else if (ids.length) anchor = pickAnchor(ids);
    var label = null;
    if (anchor) label = g ? g.name + " · " + muscleInfo(anchor).label : muscleInfo(anchor).label;
    return { ids: ids, label: label, anchor: anchor, ex: g, day: d };
  }
  // Prefer a primary mover that is clearly on one side, in body order.
  function pickAnchor(ids) {
    var side = sideForMuscles(ids);
    for (var i = 0; i < ids.length; i++) { var s = muscleInfo(ids[i]).side; if (s === side || s === "both") return ids[i]; }
    return ids[0];
  }
  function sideForMuscles(ids) {
    var f = 0, b = 0;
    ids.forEach(function (id) { var s = muscleInfo(id).side; if (s === "front") f++; else if (s === "back") b++; });
    return b > f ? "back" : "front";
  }

  function applyWorkoutShading() {
    if (!viewer || !viewer.loaded) return;
    var hl = workoutHighlight();
    IDS.forEach(function (id) {
      var m = viewer.mats[id];
      if (!m) return;
      var on = hl.ids.indexOf(id) >= 0;
      m.color.copy(lin(on ? COLORS.selected : COLORS.stone));
      m.userData.u.uGlow.value = on ? (id === hl.anchor && hl.ex ? 0.85 : 0.7) : 0;
      m.userData.u.uGlowCol.value.copy(lin(on ? COLORS.glow : COLORS.stone));
      m.userData.state = on ? "worked" : "rest";
    });
    viewer.calloutId = hl.anchor;
    viewer.calloutLabel = hl.label;
    viewer.calloutHide = !hl.anchor;
    if (hl.anchor) viewer.anchorsFor(hl.anchor);
    viewer.render();
  }

  function rotateForWorkout(animate) {
    if (!viewer) return;
    var hl = workoutHighlight();
    if (!hl.ids.length) return;
    var side = hl.anchor && S.focus ? muscleInfo(hl.anchor).side : sideForMuscles(hl.ids);
    if (side === "both") side = sideForMuscles(hl.ids);
    var facing = Math.cos(viewer.anim ? viewer.anim.y1 : viewer.pivot.rotation.y) >= 0 ? "front" : "back";
    if (facing === side) return;
    var y = side === "back" ? Math.PI : 0;
    if (animate === false) { viewer.pivot.rotation.set(0, y, 0); S.rotY = y; S.rotX = 0; viewer.render(); updateSideTag(); }
    else viewer.animateTo(y, 0);
  }

  function tapWorkoutMuscle(id) {
    var hl = workoutHighlight();
    S.focus = hl.ids.indexOf(id) >= 0 ? id : null;
    if (!S.focus) return; // tapping a muscle that wasn't worked keeps the current highlight
    refreshWorkouts();
    applyShading();
    var side = muscleInfo(id).side;
    if (viewer && side !== "both") {
      var facing = Math.cos(viewer.anim ? viewer.anim.y1 : viewer.pivot.rotation.y) >= 0 ? "front" : "back";
      if (facing !== side) viewer.animateTo(side === "back" ? Math.PI : 0, 0);
    }
    var chip = wrap && wrap.querySelector('.m3-wchip[data-m3wm="' + id + '"]');
    if (chip && chip.scrollIntoView) chip.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }

  function kindLabel(k) { return k === "skipped" ? "Skipped" : k === "cardio" ? "Cardio" : k === "recovery" ? "Recovery" : k === "sport" ? "Sport" : ""; }

  function workoutsHTML() {
    var d = currentDay();
    var h = '<div class="m3-card m3-wcard">';
    if (!DAYS_BUILT) {
      h += '<div class="m3-daypick m3-loading">Loading your logged workouts…</div>';
    } else if (!d) {
      h += '<div class="m3-empty">No workouts logged as done yet.</div>';
    } else {
      var i = dayIndex();
      h += '<div class="m3-daypick">' +
        '<button class="m3-daynav" data-m3daynav="1" aria-label="Newer workout"' + (i <= 0 ? " disabled" : "") + '>‹</button>' +
        '<label class="m3-daysel"><span class="sr-only">Workout day</span><select data-m3daysel aria-label="Workout day">' +
        workoutDays.map(function (x) { return '<option value="' + esc(x.date) + '"' + (x.date === d.date ? " selected" : "") + ">" + esc(fmtMDShort(x.date) + " · " + x.title) + "</option>"; }).join("") +
        '</select></label>' +
        '<button class="m3-daynav" data-m3daynav="-1" aria-label="Older workout"' + (i >= workoutDays.length - 1 ? " disabled" : "") + '>›</button>' +
        "</div>";
      h += '<div class="m3-daychips" role="listbox" aria-label="Logged workout days">' + workoutDays.map(function (x) {
        return '<button class="m3-daychip' + (x.date === d.date ? " on" : "") + '" data-m3daychip="' + esc(x.date) + '" role="option" aria-selected="' + (x.date === d.date) + '"><b>' + esc(fmtMDShort(x.date)) + "</b><span>" + esc(x.title) + "</span></button>";
      }).join("") + "</div>";
    }
    h += '<div class="m3-whead">' + workoutHeadHTML() + "</div>";
    h += '<div class="m3-wkstagehost"></div>';
    h += '<div class="m3-legend m3-wlegend"><span><i class="m3-selkey" style="background:' + CSS_COLORS.selected + '"></i><span class="m3-wlegendtxt">' + (S.ex != null ? "Worked by this exercise" : "Worked this day") + '</span></span>' +
      '<span><i style="background:' + CSS_COLORS.stone + '"></i>Not worked</span></div>';
    h += '<div class="m3-wchips">' + workoutChipsHTML() + "</div>";
    h += "</div>";
    h += '<div class="m3-detail m3-wlist">' + workoutListHTML() + "</div>";
    h += '<p class="m3-credit">3D body adapted from <a href="https://github.com/robin38n/human-muscle-rig" target="_blank" rel="noopener">human-muscle-rig</a> © 2026 Robin Neubauer, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Adapted from <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" target="_blank" rel="noopener">BodyParts3D</a>, © The Database Center for Life Science licensed under CC Attribution 4.0 International. <a href="models/ATTRIBUTION.txt" target="_blank" rel="noopener">Changes made</a></p>';
    return h;
  }

  function workoutHeadHTML() {
    var hl = workoutHighlight();
    var d = hl.day;
    if (!d) return "";
    var n = hl.ids.length;
    var title = fmtMDShort(d.date) + " · " + d.title;
    var sub;
    if (hl.ex) {
      sub = hl.ex.muscles.length ? esc(hl.ex.name) + " — " + n + " muscle" + (n === 1 ? "" : "s") + " worked" : esc(hl.ex.name) + " — " + (hl.ex.kind === "skipped" ? "skipped, no muscles highlighted" : "no specific muscles highlighted");
    } else {
      var onlyOther = d.groups.length && d.groups.every(function (g) { return g.kind !== "strength"; });
      sub = n ? n + " muscle" + (n === 1 ? "" : "s") + " worked" : (onlyOther ? "sport / cardio day — no specific muscles to highlight" : "no muscles highlighted");
    }
    var meta = [];
    if (d.duration) meta.push(esc(d.duration));
    if (d.burn && d.burn.low != null) meta.push("Burn ~" + esc(d.burn.low) + "–" + esc(d.burn.high) + " kcal");
    return '<div class="m3-wtitle">' + esc(fmtShort(d.date)) + '</div><div class="m3-wname">' + esc(d.title) + '</div>' +
      '<div class="m3-wsub' + (hl.ex ? " ex" : "") + '">' + (hl.ex ? sub : esc(title) + " — " + sub) + "</div>" +
      (meta.length && !hl.ex ? '<div class="m3-wmeta">' + meta.join(" · ") + "</div>" : "");
  }
  function workoutChipsHTML() {
    var hl = workoutHighlight();
    if (!hl.day) return "";
    if (!hl.ids.length) return '<div class="m3-empty">' + (hl.ex ? "This entry doesn’t target specific muscles." : "No muscle work logged for this day.") + "</div>";
    return hl.ids.map(function (id) {
      return '<button class="m3-wchip' + (id === hl.anchor ? " on" : "") + '" data-m3wm="' + id + '"><i></i>' + esc(muscleInfo(id).label) + "</button>";
    }).join("");
  }
  function muscleBadges(g) {
    if (g.kind !== "strength" && g.kind !== "sport") return "";
    if (!g.muscles.length) return "";
    return '<div class="m3-wbadges">' + g.muscles.map(function (id) { return '<span class="m3-wbadge">' + esc(muscleInfo(id).label) + "</span>"; }).join("") + "</div>";
  }
  function workoutListHTML() {
    var d = currentDay();
    if (!d) return DAYS_BUILT ? "" : '<div class="m3-empty">Loading…</div>';
    var h = '<div class="m3-wlhead"><h3>Logged exercises</h3><span class="m3-count">' + d.groups.length + " entr" + (d.groups.length === 1 ? "y" : "ies") + "</span></div>";
    h += '<div class="m3-wallrow"><button class="m3-wall' + (S.ex == null ? " on" : "") + '" data-m3wall="1" aria-pressed="' + (S.ex == null) + '">All exercises this day</button><span class="m3-whint">Tap an exercise to see where it worked</span></div>';
    h += '<div class="m3-witems">' + d.groups.map(function (g, gi) {
      var multi = g.sets.length > 1;
      var cls = "m3-witem k-" + g.kind + (S.ex === gi ? " on" : "");
      var s = '<button class="' + cls + '" data-m3ex="' + gi + '" aria-pressed="' + (S.ex === gi) + '">';
      s += '<div class="m3-wtop"><span class="m3-wexname">' + esc(g.name) + "</span>";
      if (multi) s += '<span class="m3-wsets">' + g.sets.length + " sets</span>";
      var kl = g.kind === "sport" && RUNNING_ITEM.test(g.name) ? "Cardio" : kindLabel(g.kind);
      if (kl) s += '<span class="m3-wkind ' + g.kind + '">' + kl + "</span>";
      s += '<span class="m3-wchev" aria-hidden="true">' + (S.ex === gi ? "●" : "›") + "</span></div>";
      if (multi) {
        s += '<ul class="m3-wsetlist">' + g.sets.map(function (st, si) {
          return "<li><b>Set " + (st.set != null ? st.set : si + 1) + "</b> " + esc(st.detail) + "</li>";
        }).join("") + "</ul>";
      } else if (g.sets[0].detail) {
        s += '<div class="m3-wdetail">' + esc(g.sets[0].detail) + "</div>";
      }
      s += muscleBadges(g);
      return s + "</button>";
    }).join("") + "</div>";
    if (d.notes.length) h += '<div class="m3-wnotes">' + d.notes.map(function (n) { return "<div>" + esc(n) + "</div>"; }).join("") + "</div>";
    return h;
  }

  function refreshWorkouts() {
    if (!wrap) return;
    var wk = wrap.querySelector(".m3-wk");
    if (!wk) return;
    if (!DAYS_BUILT && health) buildWorkoutDays();
    var stage = wk.querySelector(".m3-stage");
    var chipsScroll = wk.querySelector(".m3-daychips"); var sl = chipsScroll ? chipsScroll.scrollLeft : 0;
    var tmp = document.createElement("div");
    tmp.innerHTML = workoutsHTML();
    var fresh = tmp.firstChild;
    if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
    wk.innerHTML = "";
    while (tmp.firstChild) wk.appendChild(tmp.firstChild);
    if (stage) { var fh = wk.querySelector(".m3-wkstagehost"); if (fh) fh.appendChild(stage); }
    if (!stage) placeStage();
    var cs = wk.querySelector(".m3-daychips"); if (cs) cs.scrollLeft = sl;
    bindWorkouts();
    if (inWorkouts()) applyShading();
  }

  function selectDay(date) {
    if (!workoutDays.some(function (x) { return x.date === date; })) return;
    S.day = date; S.ex = null; S.focus = null;
    refreshWorkouts();
    scrollDayChip();
    rotateForWorkout(true);
  }
  function scrollDayChip() {
    var c = wrap && wrap.querySelector(".m3-daychip.on");
    if (c && c.scrollIntoView) c.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }
  function selectExercise(gi) {
    var d = currentDay();
    if (!d || !d.groups[gi]) return;
    S.ex = S.ex === gi ? null : gi;
    S.focus = null;
    refreshWorkouts();
    rotateForWorkout(true);
  }
  function bindWorkouts() {
    if (!wrap) return;
    wrap.querySelectorAll("[data-m3daynav]").forEach(function (b) { b.onclick = function () {
      var i = dayIndex() + Number(b.dataset.m3daynav) * -1; // +1 (newer) moves toward index 0
      if (i >= 0 && i < workoutDays.length) selectDay(workoutDays[i].date);
    }; });
    var sel = wrap.querySelector("[data-m3daysel]");
    if (sel) sel.onchange = function () { selectDay(sel.value); };
    wrap.querySelectorAll("[data-m3daychip]").forEach(function (b) { b.onclick = function () { selectDay(b.dataset.m3daychip); }; });
    wrap.querySelectorAll("[data-m3ex]").forEach(function (b) { b.onclick = function () { selectExercise(Number(b.dataset.m3ex)); }; });
    var all = wrap.querySelector("[data-m3wall]");
    if (all) all.onclick = function () { if (S.ex != null || S.focus) { S.ex = null; S.focus = null; refreshWorkouts(); rotateForWorkout(true); } };
    wrap.querySelectorAll("[data-m3wm]").forEach(function (b) { b.onclick = function () { tapWorkoutMuscle(b.dataset.m3wm); }; });
  }

  function setGuideView(view) {
    S.guideView = view === "library" ? "library" : "workouts";
    if (!wrap) return;
    var lib = wrap.querySelector(".m3-lib"), wk = wrap.querySelector(".m3-wk");
    if (lib) lib.hidden = S.guideView !== "library";
    if (wk) wk.hidden = S.guideView !== "workouts";
    wrap.querySelectorAll("[data-m3subview]").forEach(function (b) {
      var on = b.dataset.m3subview === S.guideView;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    });
    placeStage();
    if (inWorkouts()) refreshWorkouts();
    applyShading();
    if (inWorkouts()) rotateForWorkout(true);
  }

  // Open 3D Muscle Guide → My Workouts on a specific logged day (from a Sessions card).
  function openWorkoutDay(date, scroll) {
    S.guideView = "workouts";
    if (DAYS_BUILT) {
      if (workoutDays.some(function (x) { return x.date === date; })) { S.day = date; S.ex = null; S.focus = null; }
    } else pendingDay = date;
    setMode("guide");
    if (wrap && wrap.firstChild) {
      setGuideView("workouts");
      if (DAYS_BUILT) { refreshWorkouts(); scrollDayChip(); rotateForWorkout(true); }
    }
    if (scroll !== false) {
      var sw = document.querySelector("#tab-workout .m3-mode");
      if (sw) window.scrollTo({ top: Math.max(0, sw.getBoundingClientRect().top + window.scrollY - 8), behavior: "smooth" });
    }
  }

  function injectSessionButtons() {
    var el = document.getElementById("tab-workout");
    if (!el) return;
    var add = function () {
      if (!health) return;
      var done = {};
      (health.days || []).forEach(function (d) { if (d.workout && d.workout.status === "done") done[d.date] = true; });
      el.querySelectorAll(".wkrow[data-date]").forEach(function (row) {
        var date = row.dataset.date;
        if (!done[date]) return;
        var nx = row.nextElementSibling;
        if (nx && nx.classList.contains("m3-v3d") && nx.dataset.m3v3d === date) return;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "m3-v3d";
        b.dataset.m3v3d = date;
        b.hidden = S.mode !== "sessions";
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.6"/><path d="M12 8v7M12 10.5 7.5 8.5M12 10.5l4.5-2M12 15l-3 6M12 15l3 6"/></svg>View on 3D body';
        b.onclick = function (e) { e.stopPropagation(); openWorkoutDay(date, true); };
        row.insertAdjacentElement("afterend", b);
      });
    };
    if (health) add(); else loadHealth().then(add).catch(function () {});
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-m3subview]");
    if (!t) return;
    setGuideView(t.dataset.m3subview);
  });

  window.MuscleGuide = {
    onRender: onRender,
    state: S,
    recency: function () { return recencyMap; },
    workoutDays: function () { if (!DAYS_BUILT) buildWorkoutDays(); return workoutDays; },
    exerciseMuscles: exerciseMuscles,
    openWorkoutDay: openWorkoutDay,
    setGuideView: setGuideView,
    select: selectMuscle,
    setMode: setMode,
    debug: function () { return { viewer: viewer, guideState: guideState, recencyMap: recencyMap }; }
  };

  var wt = document.getElementById("tab-workout");
  if (wt && wt.children.length) onRender("workout");
})();
