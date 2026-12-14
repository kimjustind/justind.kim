// Justin Kim's paper island. All coordinates, folds and surface colors are authored here.
(async () => {
  'use strict';
  const clock = document.querySelector('#local-clock');
  const toggle = document.querySelector('#theme-toggle');
  const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = t => t*t*(3-2*t);
  // Cache the sRGB steps from #dceef2 to #101b30 for the browser chrome and fallback.
  const skyColors = Array.from({length:257}, (_, i) => {
    const channel = (day, night) => Math.round(day + (night-day)*i/256).toString(16);
    return '#' + channel(0xdc,0x10) + channel(0xee,0x1b) + channel(0xf2,0x30);
  });
  let clockTimer, dark, manualTarget;
  let blendFrom, blendElapsed, blendPrevious;
  let drawScene, frame = 0;

  function setDark(value) {
    if (value === dark) return;
    dark = value;
    const night = dark >= .5;
    document.body.classList.toggle('night', night);
    document.body.classList.toggle('day', !night);
    document.body.style.setProperty('--dark', dark);
    const sky = skyColors[Math.round(256*dark)];
    document.body.style.setProperty('--sky', sky);
    if (themeColor) themeColor.content = sky;
  }
  function nameToggle(target) {
    if (toggle) toggle.textContent = target >= .5 ? 'Switch to day' : 'Switch to night';
  }
  function tick() {
    clearTimeout(clockTimer);
    const now = new Date();
    if (clock) {
      clock.textContent = timeFormat.format(now);
      clock.dateTime = now.toISOString();
    }
    if (manualTarget === undefined) {
      // Dawn and dusk mirror each other around 13:00. Full day lasts from 08:00 to 18:00.
      const hours = now.getHours() + now.getMinutes()/60;
      const value = ease(Math.max(0, Math.min(1, (Math.abs(hours-13)-5)/2)));
      if (dark !== value) {
        setDark(value);
        nameToggle(value);
        if (drawScene) invalidate();
      }
    }
    clockTimer = setTimeout(tick, 60000 - (Date.now() % 60000));
  }

  // Keep the sky and the island on the same frame, even while three.js is loading.
  function invalidate() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    if (blendPrevious !== undefined) {
      // A slow frame or a hidden tab shouldn't skip the whole twilight.
      blendElapsed += Math.min(200, Math.max(0, now-blendPrevious));
      blendPrevious = now;
      if (media.matches || blendElapsed >= 1200) {
        setDark(manualTarget);
        blendPrevious = undefined;
      } else {
        setDark(blendFrom + (manualTarget-blendFrom)*ease(blendElapsed/1200));
        invalidate();
      }
    }
    drawScene?.(now);
  }
  toggle?.addEventListener('click', () => {
    manualTarget = (manualTarget ?? dark) >= .5 ? 0 : 1;
    nameToggle(manualTarget);
    blendFrom = dark;
    blendElapsed = 0;
    blendPrevious = media.matches ? undefined : performance.now();
    if (media.matches) setDark(manualTarget);
    invalidate();
  });
  tick();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(clockTimer);
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      tick();
      invalidate();
    }
  });
  window.addEventListener('pagehide', () => clearTimeout(clockTimer));
  window.addEventListener('pageshow', tick);
  const controls = document.querySelector('.sky-controls');
  if (controls) controls.hidden = false;
  const stage = document.querySelector('#island-scene');
  if (!stage) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  const label = document.querySelector('#object-label');

  let renderer;
  let disposeWorld = () => {};
  function fallback() {
    drawScene = undefined;
    disposeWorld();
    renderer?.dispose();
    document.body.classList.remove('scene-ready');
    canvas.remove();
    for (const name of ['role','aria-label','aria-describedby']) stage.removeAttribute(name);
    if (label) label.hidden = true;
  }

  try {
    const T = await import('https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    stage.prepend(canvas);
    function buildWorld() {
      const scene = new T.Scene();
      const events = new AbortController();
      const listen = (target, name, handler) => target.addEventListener(name, handler, { signal: events.signal });
      let selected, gesture, reaction, previous = 0, elapsed = 0;
      let resetTimer, observer;
      const camera = new T.OrthographicCamera(-5, 5, 4, -4, 0.1, 60);
      camera.position.set(0, 8.17, 17);
      camera.lookAt(0, 0.22, 0);
      camera.updateMatrixWorld();
      const group = (parent, x = 0, y = 0, z = 0) => {
        const node = new T.Group();
        parent.add(node);
        node.position.set(x, y, z);
        return node;
      };
      const land = group(scene);
      disposeWorld = () => {
        clearTimeout(resetTimer);
        observer?.disconnect();
        events.abort();
        if (gesture && canvas.hasPointerCapture(gesture.id)) canvas.releasePointerCapture(gesture.id);
        if (label) {
          label.textContent = '';
          label.hidden = true;
        }
        const materials = new Set();
        scene.traverse(node => {
          node.geometry?.dispose();
          if (Array.isArray(node.material)) node.material.forEach(mat => materials.add(mat));
          else if (node.material) materials.add(node.material);
        });
        materials.forEach(material => material.dispose());
        scene.clear();
        renderer.renderLists.dispose();
      };

      const tau = Math.PI * 2;
      const darkness = {value:dark};
      const palette = (day, night = day) => [new T.Color(day), new T.Color(night)];
      const grass = palette('#a7c878', '#547487');
      const sand = palette('#efd39e', '#c1bec0');
      const stone = palette('#ab8291', '#626681');
      const pine = palette('#438979', '#448994');
      const cream = palette('#fff0ce', '#cde8ee');
      const coral = palette('#e26e58', '#67cee6');
      const leather = palette('#c48748', '#93a6e5');
      const brass = palette('#ffcd70', '#d0f2ff');
      const ink = palette('#273043');

      // Fixed upper-left key with cool fill. Local grain stays on the
      // paper during rotation.
      const stock = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: {dark:darkness},
        vertexShader: `
          uniform float dark;
          attribute vec3 tint, nightTint;
          varying vec3 color, paper;
          void main() {
            vec3 n = normalize(mat3(modelMatrix) * normal);
            float key = 0.37 + 0.63 * dot(n, normalize(vec3(-.64,.89,.57)));
            vec3 light = mix(vec3(.34,.42,.61),vec3(1.09,1.04,.97),key);
            light *= 1. + 4.*dark*(1.-dark)*vec3(.09,.005,-.075);
            color = mix(tint,nightTint,dark) * light;
            paper = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }`,
        fragmentShader: `
          uniform float starOpacity;
          varying vec3 color, paper;
          #ifdef FOOT_COUNT
            uniform vec4 feet[FOOT_COUNT];
          #endif
          void main() {
            vec3 cell = floor(paper * 104.);
            float grain = fract(sin(dot(cell,vec3(17.1,61.7,29.3)))*4375.8);
            gl_FragColor = vec4(color*(1.+0.035*(grain-0.5)),1.);
            #ifdef FOOT_COUNT
            for (int i=0;i<FOOT_COUNT;i++) {
              vec4 foot = feet[i];
              vec2 d = (paper.xz-foot.xy)/foot.z;
              vec2 offset = d-vec2(.38,-.29);
              float spread = length(vec2(dot(offset,vec2(.69,-.52)),dot(offset,vec2(.9,1.2))));
              float shade = .31*(1.-smoothstep(.0,1.,spread)) + .41*(1.-smoothstep(.0,.67,length(d)));
              gl_FragColor.rgb *= 1.-shade*exp(1.58*min(0.,foot.w));
            }
            #endif
            #ifdef STARS
              gl_FragColor.a = starOpacity;
            #endif
            #include <colorspace_fragment>
          }`
      });

      // Each independently moving piece gets one mesh, even when assembled from
      // several sheets. Front relief and the contrasting cut edge survive a full turn.
      function sheet(parent, build) {
        const positions = [], colors = [], nightColors = [];
        function tri(a, b, c, [day, night]) {
          positions.push(...a, ...b, ...c);
          for (let i = 0; i < 3; i++) {
            colors.push(day.r, day.g, day.b);
            nightColors.push(night.r, night.g, night.b);
          }
        }
        // Outline counterclockwise in the XY plane. Peak can be offset to
        // tuck the diagonal valley folds toward a corner rather than the middle.
        function panel(outline, back, front, peak, hue, edge = hue) {
          const base = [...peak.slice(0, 2), back];
          outline.forEach(([x,y], i) => {
            const [u,v] = outline[(i+1) % outline.length];
            const a = [x,y,front], b = [u,v,front], c = [x,y,back], d = [u,v,back];
            tri(a,b,peak,hue);
            tri(d,c,base,edge);
            tri(c,d,b,edge);
            tri(c,b,a,edge);
          });
        }
        function rect(x,y,w,h,z,depth,hue) {
          panel([[x,y],[x+w,y],[x+w,y+h],[x,y+h]], z-depth,z,
            [x+w*0.47,y+h*0.54,z+Math.min(0.025,depth*0.2)],hue);
        }
        build(tri, panel, rect);
        const geom = new T.BufferGeometry();
        for (const [key, values] of [['position',positions],['tint',colors],['nightTint',nightColors]]) {
          geom.setAttribute(key,new T.Float32BufferAttribute(values,3));
        }
        geom.computeVertexNormals();
        const mesh = new T.Mesh(geom,stock);
        parent.add(mesh);
        return mesh;
      }

      // Clockwise contours in XZ, viewed from above the worktable.
      const moss = palette('#759e50','#397579');
      const leaf = palette('#cddd69','#80bfaa');
      const slate = palette('#77677e','#394368');
      const shale = palette('#c18f80','#65698a');
      const bark = palette('#895337','#50476a');
      const ice = palette('#f9e8b1','#9deaff');
      const roots = [[-1.09,-1.26,1.07,.24],[-.52,-1.61,.55,-.31],[1.42,-1.29,.77,.53]];
      let turfCount;
      const ground = sheet(land, tri => {
        function bridge(top,bottom,hue) {
          top.forEach((a,i) => {
            const j = (i+1)%top.length;
            tri(top[j],a,bottom[i],hue);
            tri(top[j],bottom[i],bottom[j],hue);
          });
        }
        function fan(row,tip,hue,down=false) {
          row.forEach((a,i) => {
            const b = row[(i+1)%row.length];
            tri(down ? b : a,down ? a : b,tip,hue);
          });
        }
        const rim = [[3.51,.13],[3.06,-.98],[2.47,-1.18],[2.09,-1.84],
          [.82,-2.09],[-.23,-2.35],[-1.61,-1.98],[-2.03,-1.46],[-2.96,-1.15],
          [-3.51,-.23],[-3.22,.82],[-2.56,1.27],[-2.12,1.85],[-.94,1.97],
          [-.12,2.34],[.81,2.05],[1.61,2.17],[2.79,1.36],[2.89,.95]];
        const dips = [.05,.12,.03,.14,.08,.19,.05,.12,.04,.17,.08,.14,.04,.2,.08,.03,.16,.07,.18];
        const contour = (s,y,d,shift=0) => rim.map(([x,z],i) =>
          [x*s+shift,y-d*dips[i],z*s]);
        const turf = contour(.84,0,0);
        fan(turf,[0,0,0],grass);
        const lip = contour(1,-.025,1);
        const hem = contour(.986,-.14,1);
        const sandBase = contour(.94,-.32,1.55);
        bridge(turf,lip,grass);
        turfCount = turf.length*9; // One top and two rim triangles per segment.
        bridge(lip,hem,moss);
        bridge(hem,sandBase,sand);
        const core = contour(.49,-.94,1.45,.14);
        bridge(sandBase,core,stone);
        fan(core,[.32,-2.32,.13],slate,true);

        // Interlock offset wedge-shaped sheets around the central keel.
        function shard(x,y,z,w,d,h,dx,dz,hue,turn) {
          const row = (s,drop) => [0,1,2,3,4].map(i => {
            const a = turn-i*tau/5;
            return [x+w*s*Math.cos(a)+dx*drop,y-h*drop,z+d*s*Math.sin(a)+dz*drop];
          });
          const cap = row(.83,0), belly = row(1,.16);
          fan(cap,[x,y+.04,z],hue);
          bridge(cap,belly,hue);
          if (h>1.2) {
            const cut = row(.53,.73);
            cut[0][1] += .13;
            cut[2][1] -= .17;
            bridge(belly,cut,hue);
            fan(cut,[x+dx,y-h,z+dz],hue,true);
          } else {
            fan(belly,[x+dx,y-h,z+dz],hue,true);
          }
        }
        for (const side of [-1,1]) {
          shard(-2.44,-.34,.36*side,.69,.73,1.12,.59,-.23*side,shale,.32);
          shard(-1.52,-.38,1.17*side,.87,.63,1.65,.71,-.49*side,stone,.72);
          shard(-.66,-.4,1.39*side,.63,.57,1.52,.51,-.56*side,shale,.1);
          shard(.43,-.45,1.39*side,.92,.63,2.27,-.27,-.83*side,stone,.43);
          shard(1.49,-.4,1.22*side,.72,.59,1.39,-.46,-.53*side,slate,.86);
          shard(2.43,-.32,.46*side,.72,.68,1.19,-.58,-.36*side,shale,.2);
        }

        function sprig(x,z,s) {
          for (const [dx,dz,h] of [[-.18,.06,.25],[.04,-.14,.38],[.22,.09,.21]]) {
            const tip = [x+dx*s,h*s,z+dz*s], mid = [x+dx*s*.5,h*s*.36,z+dz*s*.5+.045];
            tri([x-.064*s,0,z],mid,tip,leaf);
            tri(mid,[x+.064*s,0,z],tip,moss);
          }
        }
        for (const [x,z,s] of [[-2.65,-.25,.83],[-1.56,-.88,.78],[1.72,-.93,.89],
          [2.72,-.13,.74],[.95,1.46,.66],[-1.62,1.29,.48],[.46,-1.67,.56]]) {
          sprig(x,z,s);
          if (s>.76) sprig(x+.21,z-.11,s*.64);
          shard(x-.19,.13*s,z+.035,.16*s,.13*s,.19*s,.02,.01,cream,.42);
          if (s<.8) shard(x+.14,.078*s,z+.1,.1*s,.09*s,.12*s,0,0,stone,.1);
        }
      });

      roots.forEach(([x,z,size,turn],index) => {
        const tree = group(land,x,0,z);
        tree.scale.set(size*.78,size,size*.83);
        tree.rotation.y = turn;
        sheet(tree,(tri,panel,rect) => {
          rect(-.081,0,.162,.77,.08,.16,bark);
          const tiers = index===1 ? [[.32,.57,1.18],[.89,.41,1.06]] :
            [[.36,.62,1.22],[.85,.51,1.07],[1.34,.36,.91]];
          tiers.forEach(([base,width,height],k) => {
            const n = index===2 ? 8 : 10;
            const hem = Array.from({length:n},(_,i) => {
              const a = i*tau/n+k*.39;
              const r = width*(i%2 ? .46 : 1+.11*Math.cos(3*a));
              return [r*Math.cos(a),base+(i%2 ? .24 : .095*Math.sin(a*2)),r*Math.sin(a)];
            });
            const tip = [(index===2 ? .12 : -.09)*k*.7,base+height,.035];
            hem.forEach((a,i) => {
              const b = hem[(i+1)%n];
              tri(b,a,tip,k===0 ? palette('#297768','#305671') : k===1 ? pine : palette('#62a477','#6cabac'));
              tri(a,b,[0,base+.27,0],moss);
            });
          });
        });
      });


      const destinations = new Map();
      function object(x,z,yaw,name,url,build) {
        const node = group(land,x,.012,z);
        node.rotation.y = yaw;
        sheet(node,build);
        destinations.set(node,{name,url,node});
        return node;
      }
      object(-2.16,.56,.32,'tbh.vc','https://tbh.vc',(tri,panel,rect) => {
        rect(-.082,0,.164,.84,.08,.16,leather);
        rect(-.14,0,.28,.09,.14,.28,bark);
        rect(-.36,.62,.72,.09,.38,.77,bark);
        const arch = [[-.43,.7],[.43,.7],[.43,1.09],[.36,1.26],[.2,1.38],
          [0,1.42],[-.2,1.38],[-.36,1.26],[-.43,1.09]];
        panel(arch,-.39,.34,[0,1.13,.35],coral);
        const trim = palette('#a93e39','#32638e');
        panel(arch.map(([x,y])=>[x*.88,1.05+(y-1.05)*.87]),.35,.37,[0,1,.38],trim);
        rect(-.32,1.04,.64,.086,.403,.026,ink);
        rect(-.33,1.125,.66,.035,.44,.07,coral);
        // A letter folds out over the sill.
        const a=[-.265,1.084,.412], b=[.255,1.084,.412];
        const c=[.28,.82,.535], d=[-.24,.82,.535], v=[.01,.904,.52];
        tri(d,c,v,sand); tri(d,v,a,cream); tri(v,c,b,cream); tri(a,v,b,ice);
        rect(-.472,.96,.046,.68,.09,.078,brass);
        rect(-.705,1.48,.255,.16,.09,.078,coral);
        rect(-.5,.959,.065,.12,.12,.13,trim);
        rect(-.21,.86,.42,.21,-.391,.012,cream);
        tri([-.21,1.07,-.406],[.21,1.07,-.406],[0,.925,-.439],sand);
      });
      object(.43,-.49,-.24,'GitHub','https://github.com/kimjustind',(tri,panel,rect) => {
        const casing = palette('#dcc49c','#829ab7');
        const screen = palette('#203741','#152341');
        const phosphor = palette('#bfea86','#83fcff');
        const shell = [[-.56,.15],[.56,.15],[.56,1.19],[.45,1.3],[-.45,1.3],[-.56,1.19]];
        panel(shell,-.28,.26,[0,.68,.265],cream,casing);
        panel(shell.map(([x,y])=>[x*.82,.71+(y-.71)*.84]),-.61,-.27,[0,.65,-.25],casing);
        // Raised bevel surrounds a recessed glass face.
        rect(-.49,.45,.98,.76,.29,.023,casing);
        rect(-.425,.51,.85,.64,.298,.014,screen);
        for (const x of [-.49,.425]) rect(x,.49,.065,.68,.34,.059,cream);
        for (const y of [.445,1.15]) rect(-.49,y,.98,.065,.34,.059,cream);
        panel([[-.28,.954],[-.14,.83],[-.28,.697],[-.33,.74],[-.23,.83],[-.33,.91]],
          .305,.31,[-.19,.83,.314],phosphor);
        rect(-.065,.696,.22,.05,.314,.012,phosphor);
        rect(.038,.284,.36,.047,.282,.018,ink);
        rect(-.396,.28,.086,.061,.287,.02,phosphor);
        for (let i=0;i<5;i++) {
          const y=.42+i*.106;
          for (const x of [-.561,.561]) {
            const a=[x,y,-.211], b=[x,y,.09], c=[x,y+.049,.09], d=[x,y+.049,-.211];
            tri(a,b,c,slate); tri(c,d,a,slate);
          }
          rect(-.32+i*.135,.34,.058,.19,-.611,.012,slate);
        }
        // Little maker's mark on the back.
        panel([[-.14,.825],[-.095,.73],[.095,.73],[.14,.825],[.11,.917],[0,1.066],[-.11,.917]],
          -.63,-.613,[0,.85,-.612],ink);
        for (const x of [-.065,.024]) rect(x,.817,.041,.067,-.632,.012,ice);
        rect(-.49,0,.98,.16,.23,.67,casing);
      });
      object(2.19,.52,-.34,'LinkedIn','https://www.linkedin.com/in/kimjustind/',(tri,panel,rect) => {
        const flap = palette('#a65032','#456496');
        const strap = palette('#773925','#313f67');
        for (const x of [-.24,.16]) {
          rect(x,.79,.08,.33,.055,.11,strap);
          rect(x-.021,.843,.122,.079,.085,.17,brass);
        }
        rect(-.247,1.056,.494,.106,.071,.142,leather);
        panel([[-.59,.017],[.59,.017],[.55,.85],[-.55,.85]],-.218,.22,[0,.42,.244],leather,strap);
        for (const s of [-1,1]) {
          const a=[s*.589,.03,-.215], b=[s*.589,.03,.218], v=[s*.573,.62,0];
          tri(a,b,v,flap);
          tri(a,v,[s*.554,.84,-.218],leather);
          tri(v,b,[s*.554,.84,.218],leather);
          const x = s*.414;
          rect(x-.046,.02,.092,.819,-.219,.034,strap);
          rect(x-.046,.03,.092,.56,.261,.039,strap);
          rect(x-.062,.39,.124,.104,.283,.03,brass);
          rect(x-.042,.418,.084,.048,.292,.013,strap);
        }
        panel([[-.57,.86],[-.52,.563],[0,.352],[.52,.563],[.57,.86]],
          .251,.286,[0,.64,.337],flap);
        rect(-.57,.812,1.14,.055,.285,.542,flap);
        rect(-.094,.278,.188,.208,.346,.081,strap);
        rect(-.074,.332,.148,.128,.365,.027,brass);
        rect(-.027,.366,.054,.048,.377,.014,strap);
        rect(-.292,.26,.584,.32,-.221,.027,flap);
        tri([-.292,.58,-.25],[.292,.58,-.25],[0,.401,-.287],leather);
      });

      const ghost = group(land,-.91,.003,1.23);
      destinations.set(ghost,{name:'',url:null,node:ghost});

      const tailWeights = [];
      const friend = sheet(ghost,emit => {
        const rim = palette('#fff9e9','#e1f6ff');
        const edge = palette('#bd9f83','#7795be');
        const back = palette('#f3dfbb','#abc8e2');

        // Trace the inside of the curl, round the tip, then sweep up around the head.
        const path = new T.Path().moveTo(-.292,.31)
          .bezierCurveTo(-.222,.225,-.316,.145,-.433,.191)
          .bezierCurveTo(-.473,.207,-.497,.237,-.519,.25)
          .bezierCurveTo(-.547,.267,-.575,.243,-.563,.213)
          .bezierCurveTo(-.523,.113,-.394,.04,-.235,.04)
          .bezierCurveTo(-.089,.04,.089,.106,.212,.202);
        const steps = 16;
        const tailEnd = path.curves.length*steps;
        path.bezierCurveTo(.338,.3,.44,.393,.44,.555)
          .bezierCurveTo(.44,.795,.262,.978,.02,.978)
          .bezierCurveTo(-.22,.978,-.405,.8,-.405,.561)
          .bezierCurveTo(-.405,.46,-.365,.399,-.292,.31);
        const outline = path.getPoints(steps).slice(0,-1);
        const count = outline.length;
        // Bisect the two unit tangents even where short tip segments meet long ones.
        const tangents = outline.map((p,i) => outline[(i+1)%count].clone().sub(p).normalize());
        const margin = outline.map((p,i) => {
          const t = tangents[(i+count-1)%count].clone().add(tangents[i]);
          return new T.Vector2(t.y,-t.x).setLength(.04).add(p);
        });
        const print = outline.map(p => [p.x,p.y,.015]);
        const cut = margin.map(p => [p.x,p.y,.015]);
        const backing = margin.map(p => [p.x,p.y,-.015]);

        // Move the print, rim and backing together to preserve the margin at the tip.
        const weights = new Map();
        for (let i=1;i<tailEnd;i++) {
          const weight = T.MathUtils.smoothstep(-outline[i].x,.295,.51);
          for (const point of [print[i],cut[i],backing[i]]) weights.set(point,weight);
        }
        function tri(a,b,c,hue) {
          tailWeights.push(weights.get(a) ?? 0,weights.get(b) ?? 0,weights.get(c) ?? 0);
          emit(a,b,c,hue);
        }

        // Pair the two sides of the curl in strips, then fan out from the face.
        function fill(a,b,c) {
          tri(print[a],print[b],print[c],ink);
          tri(backing[c],backing[b],backing[a],back);
        }
        for (let i=0,j=tailEnd;i<j;i++,j--) {
          fill(i,i+1,j);
          if (i+1 < j-1) fill(i+1,j-1,j);
        }
        print.push([.02,.55,.015]);
        backing.push([.02,.55,-.015]);
        fill(count,0,tailEnd);
        for (let i=0;i<count;i++) {
          const j = (i+1)%count;
          if (i>=tailEnd) fill(count,i,j);
          tri(print[i],cut[i],cut[j],rim);
          tri(print[i],cut[j],print[j],rim);
          tri(backing[i],backing[j],cut[j],edge);
          tri(backing[i],cut[j],cut[i],edge);
        }

        // Tilt the hat around the middle of its brim, just above the ink.
        const crown = palette('#543959','#655387');
        const band = palette('#9fd8f2','#c4ecff');
        const c = Math.cos(.4), s = Math.sin(.4);
        const point = (x,y,z) => [.197+c*x+s*y,.908-s*x+c*y,.026+.01*z];
        let prev;
        for (const [x,y,u,v,hue] of [
          [0,0,0,-.03,crown],
          [.22,0,.25,-.03,crown],
          [.22,.055,.25,.085,crown],
          [.125,.055,.155,.085,crown],
          [.13,.12,.16,.12,band],
          [.15,.28,.184,.31,crown],
          [0,.28,0,.31,crown]
        ]) {
          const row = [point(-x,y,1),point(x,y,1),point(u,v,1),
            point(u,v,-1),point(-u,v,-1),point(-u,v,1)];
          if (prev) [hue,rim,edge,back,edge,rim].forEach((color,j) => {
            const k = (j+1)%row.length;
            tri(prev[j],prev[k],row[k],color);
            tri(prev[j],row[k],row[j],color);
          });
          prev = row;
        }
      });
      friend.geometry.setAttribute('tailWeight',new T.Float32BufferAttribute(tailWeights,1));
      const bend = new T.Vector2(), sway = new T.Vector2();
      const eyes = new T.Vector4(); // Left and right opening, then shared gaze X/Y.
      friend.material = new T.ShaderMaterial({
        uniforms:{dark:darkness,bend:{value:bend},sway:{value:sway},eyes:{value:eyes}},
        vertexShader:`
          uniform vec2 bend, sway;
          uniform float dark;
          attribute float tailWeight;
          attribute vec3 tint, nightTint;
          varying vec3 cheek, color;
          void main() {
            cheek = position;
            color = mix(tint,nightTint,dark);
            float y = position.y;
            float t = max(0., y-.72);
            vec3 p = position;
            p.x += y*bend.x + t*bend.y;
            p.xy += tailWeight*sway;
            gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
        fragmentShader:`
          uniform vec4 eyes;
          varying vec3 cheek, color;
          float eye(vec2 p, float opening) {
            float shut = 1.-smoothstep(.14,.83,opening);
            p.y += shut*(3.4*p.x*p.x-.016);
            vec2 radii = vec2(.089+.009*shut,.019+.105*opening);
            float edge = length(p/radii)-1.;
            float aa = max(.001,.55*fwidth(edge));
            return 1.-smoothstep(-aa,aa,edge);
          }
          void main() {
            vec2 cell = floor(cheek.xy*104.);
            float grain = fract(sin(dot(cell,vec2(17.1,61.7)))*4375.8);
            vec3 c = color*(.95+.06*(cheek.y-cheek.x)+.09*(grain-.5));
            vec2 p = vec2(cheek.x-eyes.z,cheek.y-.555-eyes.w);
            vec2 offset = vec2(.157,0.);
            float whites = max(eye(p+offset,eyes.x),eye(p-offset,eyes.y))*step(abs(cheek.z-.015),.001);
            gl_FragColor = vec4(mix(c,vec3(.91,.96,1.),whites),1.);
            #include <colorspace_fragment>
          }`
      });
      // Match the local paper motion for ray tests. Hover moves the whole group.
      friend.getVertexPosition = function(i,p) {
        p.fromBufferAttribute(this.geometry.attributes.position,i);
        const tail = this.geometry.attributes.tailWeight.getX(i);
        p.x += p.y*bend.x + Math.max(0,p.y-.72)*bend.y + tail*sway.x;
        p.y += tail*sway.y;
        return p;
      };
      friend.geometry.boundingSphere = new T.Sphere(new T.Vector3(0,.65,0),1.1);

      function star(parent,x,y,z,r,hue,points=4) {
        const node = group(parent,x,y,z);
        sheet(node,(_,panel) => {
          const outline = Array.from({length:points*2},(_,i) => {
            const a = Math.PI/2+i*Math.PI/points, d = r*(i%2 ? .4 : 1);
            return [Math.cos(a)*d,Math.sin(a)*d];
          });
          panel(outline,-r*.09,0,[0,0,r*.34],hue);
        });
        return node;
      }
      function starPaper(opacity) {
        const paper = stock.clone();
        paper.uniforms.dark = darkness;
        paper.uniforms.starOpacity = opacity;
        paper.defines = { STARS: true };
        paper.transparent = true;
        return paper;
      }
      const spark = star(land,0,0,0,.23,brass,5);
      const twinkle = {value:1};
      spark.children[0].material = starPaper(twinkle);
      spark.children[0].material.side = T.FrontSide;
      spark.visible = false;

      // Face the paper backdrop toward the camera. Its coordinates are CSS
      // pixels, measured from the centre of the available scene.
      const sky = group(scene);
      sky.quaternion.copy(camera.quaternion);
      sky.position.set(0,0,-30).applyMatrix4(camera.matrixWorld);
      const glints = [], pinpoints = [];
      // Small fixed clusters leave gaps around the larger stars.
      const lights=sheet(sky,tri => {
        for (const [x,y,r] of [
          [.052,.096,1],[.115,.19,1.6],[.16,.08,1],[.26,.274,1.1],[.28,.155,1.4],
          [.36,.07,1.3],[.425,.096,1.2],[.57,.11,1.6],[.62,.18,.85],[.68,.065,1.1],
          [.928,.103,1.6],[.955,.27,1],[.87,.32,1.2],[.08,.38,1],[.175,.505,1.4],
          [.913,.476,1.2],[.92,.67,1.5],[.81,.72,1],[.76,.81,1.2],[.865,.85,1],
          [.04,.63,1.3],[.116,.755,1],[.29,.816,1.5],[.12,.86,.9],[.32,.89,.9]]) {
          const hue=palette(r>1.25 ? '#b0d2ed' : '#788eb6');
          function point(dx,dy) {
            pinpoints.push({x,y,dx,dy});
            return [dx,dy,0];
          }
          tri(point(-r,0),point(0,-r),point(r,0),hue);
          tri(point(-r,0),point(r,0),point(0,r),hue);
        }
      });
      for (const [x,y,r] of [[.071,.165,9],[.205,.105,13],[.348,.176,7],[.53,.105,8],
        [.626,.18,10],[.944,.431,8],[.054,.495,6],[.899,.686,11],[.245,.768,8],[.71,.84,8]]) {
        const node=star(sky,0,0,1,r,palette('#e7f7ff'));
        glints.push({node,x,y});
      }
      const starlight = starPaper(darkness);
      sky.traverse(node => { if (node.isMesh) node.material = starlight; });

      function layoutSky(w,h) {
        sky.scale.setScalar(2*camera.top/h);
        const unit=Math.min(w,1.14*h);
        const margin=(w-unit*.87)/2;
        const wide=margin>unit*.29;
        const compact=!wide && w>.75*h;
        // Scale only the centres with the viewport. Keep each diamond in CSS pixels.
        const positions=lights.geometry.attributes.position;
        pinpoints.forEach(({x,y,dx,dy},i) => {
          positions.setXY(i,(x-.5)*w+dx,(.5-y)*h+dy);
        });
        positions.needsUpdate=true;
        lights.geometry.computeBoundingSphere();
        for (const g of glints) {
          g.node.visible=wide || g.y<.21 || g.y>.65 || g.x>.91;
          if (compact && g.x>.2 && g.x<.8 && g.y>.15) g.node.visible=false;
          g.node.position.set((g.x-.5)*w,(.5-g.y)*h,1);
          g.size=Math.min(1.15,unit/625);
        }
      }
      function skyPose(time) {
        for (let i=0; i<glints.length; i++) {
          const {node,size} = glints[i];
          const pulse=.96+.14*Math.sin(time*(.83+i*.031)+i*4);
          node.scale.set(.77*size*pulse,size*pulse,1);
        }
      }

      // Shade the actual turf triangles so shadows end at the cut edge.
      // Coordinates stay in island space as the visitor spins the scene.
      const feet = [...destinations.values()].map(({node,url}) =>
        new T.Vector4(node.position.x,node.position.z,url ? .78 : .63,0));
      for (const [x,z,size] of roots) feet.push(new T.Vector4(x,z,size*.68,0));
      const lawn = stock.clone();
      lawn.uniforms.dark = darkness;
      lawn.uniforms.feet = {value:feet};
      lawn.defines = { FOOT_COUNT: feet.length };
      ground.material = [stock,lawn];
      ground.geometry.addGroup(0,turfCount,1);
      ground.geometry.addGroup(turfCount,ground.geometry.attributes.position.count-turfCount,0);

      const ray = new T.Raycaster();
      const mouse = new T.Vector2();
      const solids = [];
      land.traverse(mesh => { if ((mesh === friend || mesh === ground || mesh.material === stock) && mesh.parent !== spark) solids.push(mesh); });
      function hit(e) {
        const box = canvas.getBoundingClientRect();
        mouse.set((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2);
        scene.updateMatrixWorld(true);
        ray.setFromCamera(mouse,camera);
        const first = ray.intersectObjects(solids,false)[0];
        return first && destinations.get(first.object.parent);
      }
      const projected = new T.Vector3();
      function select(target) {
        selected = target;
        canvas.style.cursor = target ? 'pointer' : 'grab';
        if (label) {
          label.textContent = target?.name || '';
          label.hidden = !target?.name;
          positionLabel();
        }
      }
      function positionLabel() {
        if (!selected?.name || !label) return;
        projected.set(0,selected.name === 'tbh.vc' ? 1.75 : 1.42,0);
        selected.node.localToWorld(projected).project(camera);
        label.style.bottom = 'auto';
        label.style.transform = 'translate(-50%, -100%)';
        label.style.left = ((1+projected.x)*50)+'%';
        label.style.top = ((1-projected.y)*50)+'%';
      }

      const rest = ghost.position.clone();
      const shadow = feet[destinations.size-1]; // The friend is the last destination.
      let queued, nextBlink = 2.6, paired = false;
      // Seconds, height, lean, hat follow-through, eyelid opening, gaze X/Y.
      const neutral = [0,1,0,0,1,0,0];
      const settle = seconds => [seconds,1,0,0,1,0,0];
      const beats = [
        // Hop
        [neutral,[.16,.74,-.07,.08,.2,0,-.03],[.24,1.21,.04,-.14,1.06,0,.046],
          [.44,.97,.04,.1,1.16,.02,.02],[.63,1.12,-.03,-.05,.94,0,-.034],
          [.71,.7,.018,-.14,0,0,-.04],[.84,1.07,0,.08,1.08,0,.01],
          [.95,.98,0,-.025,1,0,0],settle(1.08)],
        // Paper flip
        [neutral,[.12,.97,-.04,.05,.82,-.04,0],[.26,.8,-.13,.14,.23,-.04,-.02],
          [.41,1.09,.045,-.16,.06,0,0],[.56,1.12,0,-.07,.05,0,0],
          [.7,.87,.12,-.14,1.15,.04,.015],[.84,1.04,-.04,.12,1.09,0,0],
          [.97,.99,.013,-.04,1,0,0],settle(1.12)],
        // Wink toward the hat, holding the squint from .31 to .66.
        [neutral,[.16,1.055,-.048,.035,1.08,-.012,.02],[.31,.91,.112,-.06,0,.014,-.014],
          [.43,.935,.095,.078,0,.014,-.008],[.66,.945,.076,.02,0,.014,-.006],
          [.8,1.035,-.03,.034,1.04,0,.008],[.96,.99,.012,-.028,1,0,0],settle(1.1)]
      ];
      const poseValues = neutral.slice();
      function pose() {
        const kind = reaction?.kind;
        const t = reaction?.age || 0;
        const keys = beats[kind];
        let idle = media.matches ? 0 : 1;
        if (keys) {
          let i=1;
          while (i<keys.length-1 && t>keys[i][0]) i++;
          const a=keys[i-1], b=keys[i], u=ease((t-a[0])/(b[0]-a[0]));
          for (let k=1;k<a.length;k++) poseValues[k]=a[k]+(b[k]-a[k])*u;
          idle *= 1-ease(Math.min(1,t/.12,(keys.at(-1)[0]-t)/.12));
        } else {
          for (let k=1;k<neutral.length;k++) poseValues[k]=neutral[k];
        }
        const [,height,lean,lag,open,look,raise] = poseValues;
        const breath = idle*Math.sin(elapsed*2.25);
        const stretch = height+.018*breath;
        const width = 1/Math.sqrt(stretch);
        ghost.scale.set(width,stretch,width);
        bend.set(lean+.012*breath, lag*1.35+.035*idle*Math.sin(elapsed*2.25-.8));
        sway.set(.018*idle*Math.sin(elapsed*2.2),.035*idle*Math.cos(elapsed*2.2));
        const blink = elapsed-nextBlink;
        const lid = Math.min(1,Math.abs(blink-.07)/.07);
        const left = kind===2 ? Math.max(1,open) : open;
        const blinkScale = 1-idle*(1-ease(lid));
        eyes.set(left*blinkScale,open*blinkScale,look,raise+.006*breath);
        if (!media.matches && blink>.15) {
          paired = !paired && Math.random()<.23;
          nextBlink += paired ? .27 : 3.1+Math.random()*2.8;
        }

        ghost.position.copy(rest);
        ghost.position.y += .14-.055*idle*Math.cos(elapsed*Math.PI/2);
        // Cancel island yaw while keeping the cutout upright under the pitched camera.
        ghost.rotation.y = -land.rotation.y;
        if (kind===0 && !media.matches) {
          const flight = T.MathUtils.clamp((t-.215)/.435,0,1);
          const arc = 4*flight*(1-flight);
          ghost.position.y += .66*arc;
          ghost.position.x += .08*arc;
        }
        const lift = ghost.position.y-rest.y;
        shadow.x = ghost.position.x;
        shadow.z = .63*width-.16*lift;
        shadow.w = -lift;
        if (kind===1 && !media.matches) {
          if (t<.26) ghost.rotation.y -= .69*ease(t/.26);
          else if (t<.71) ghost.rotation.y += -.69+(tau+.98)*ease((t-.26)/.45);
          else ghost.rotation.y += .29*Math.cos((t-.71)*20)*(1-ease((t-.71)/.41))**3;
        }
        // Pop from the outer corner of the wink, then drift up past the brim.
        spark.visible = kind===2 && t>.26 && t<.8;
        if (spark.visible) {
          const f = (t-.26)/.54;
          const pop = .9*ease(Math.min(1,f/.21))-.14*T.MathUtils.smoothstep(f,.21,.39);
          twinkle.value = 1-T.MathUtils.smoothstep(t,.6,.8);
          spark.position.set(.36+.315*(1-(1-f)**5),.54+.29*f,.115)
            .applyQuaternion(ghost.quaternion).add(ghost.position);
          spark.rotation.y = ghost.rotation.y;
          spark.rotation.z = .55-3.3*f;
          spark.scale.setScalar(pop*twinkle.value);
        }
      }

      drawScene = now => {
        if (gl.isContextLost()) return;
        darkness.value = dark;
        const dt = previous ? Math.min(.05,(now-previous)/1000) : 0;
        previous = now;
        elapsed += dt;
        land.position.y = media.matches ? 0 : .063*Math.sin(elapsed*1.12);
        if (reaction && !media.matches) {
          reaction.age += dt;
          if (reaction.age >= beats[reaction.kind].at(-1)[0]) {
            reaction = queued;
            queued = undefined;
          }
        }
        sky.visible = dark > 0;
        if (sky.visible) skyPose(media.matches ? 0 : elapsed);
        pose();
        positionLabel();
        renderer.render(scene,camera);
        document.body.classList.add('scene-ready');
        if (!media.matches) invalidate();
      };
      function poke() {
        clearTimeout(resetTimer);
        const kind = Math.floor(Math.random()*3);
        const next = {kind,age:media.matches ? [.16,.18,.43][kind] : 0};
        // Coalesce rapid taps into one follow-up after the feet settle.
        if (reaction && !media.matches) queued = next;
        else reaction = next;
        if (media.matches) resetTimer = setTimeout(() => { reaction=null; invalidate(); },190);
        invalidate();
      }

      canvas.style.touchAction='none';
      listen(canvas,'pointerdown',e => {
        if (!e.isPrimary || e.button !== 0 || gesture) return;
        const target = hit(e);
        gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,yaw:land.rotation.y,target,
          alreadySelected:selected === target,drag:false};
        canvas.setPointerCapture(e.pointerId);
        select(target);
      });
      listen(canvas,'pointermove',e => {
        if (!e.isPrimary) return;
        if (!gesture) {
          if (e.pointerType === 'mouse') select(hit(e));
          return;
        }
        if (e.pointerId !== gesture.id) return;
        const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
        if (Math.hypot(dx,dy)>6) gesture.drag=true;
        if (gesture.drag) {
          select(null);
          canvas.style.cursor='grabbing';
          land.rotation.y=gesture.yaw+dx*tau/Math.max(340,canvas.clientWidth*.78);
          invalidate();
        }
      });
      listen(canvas,'pointerup',e => {
        if (e.pointerId !== gesture?.id) return;
        const {drag,target,alreadySelected} = gesture;
        gesture=null;
        const end=hit(e);
        select(drag ? null : end);
        if (drag || !end || end !== target) return;
        if (!end.url) poke();
        else if (e.pointerType === 'mouse' || alreadySelected) {
          window.open(end.url,'_blank','noopener,noreferrer');
        }
      });
      function cancelGesture(e) {
        if (gesture?.id === e.pointerId) { gesture=null; select(null); }
      }
      listen(canvas,'pointercancel',cancelGesture);
      listen(canvas,'lostpointercapture',cancelGesture);
      listen(canvas,'pointerleave',e => {
        if (!gesture && e.pointerType === 'mouse') select(null);
      });
      function resize() {
        const w=canvas.clientWidth, h=canvas.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1,2));
        renderer.setSize(w,h,false);
        const halfHeight = Math.max(3.55,4.04*h/w);
        camera.top=halfHeight;
        camera.bottom=-halfHeight;
        camera.right=halfHeight*w/h;
        camera.left=-camera.right;
        camera.updateProjectionMatrix();
        layoutSky(w,h);
        invalidate();
      }
      observer = new ResizeObserver(resize);
      observer.observe(canvas);
      listen(media,'change',() => {
        clearTimeout(resetTimer);
        reaction=queued=undefined;
        invalidate();
      });
      listen(document,'visibilitychange',() => {
        previous=0;
        if (document.hidden) {
          gesture=null;
          select(null);
        }
      });
      listen(canvas,'webglcontextlost',() => { select(null); document.body.classList.remove('scene-ready'); });
      listen(canvas,'webglcontextrestored',resize);
      resize();
    }
    buildWorld();
  } catch {
    fallback();
  }
})();
