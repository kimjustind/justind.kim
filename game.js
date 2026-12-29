// Justin Kim's paper island. All coordinates, folds and surface colors are authored here.
(async () => {
  'use strict';
  const clock = document.querySelector('#local-clock');
  const bar = document.querySelector('.time-bar');
  const nowButton = document.querySelector('#time-now');
  const root = document.body;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = t => t*t*(3-2*t);
  // Cache the sRGB steps from #dceef2 to #101b30 for the browser chrome and fallback.
  const skyColors = Array.from({length:257}, (_, i) => {
    const channel = (day, night) => Math.round(day + (night-day)*i/256).toString(16);
    return '#' + channel(0xdc,0x10) + channel(0xee,0x1b) + channel(0xf2,0x30);
  });
  const DAY = 1440, PER_PX = DAY/640;
  const wrap = value => ((value % DAY) + DAY) % DAY;
  // A chosen wall time may not exist on today's date.
  const minuteOfDay = value => wrap(Math.floor(value));
  const twoDigits = n => String(n).padStart(2,'0');
  const formatTime = minute => twoDigits(Math.floor(minute/60)) + ':' + twoDigits(minute%60);
  const darkness = {value:0};
  const sunDir = {value:[0,.89,.57]};
  let minutes, goal, roll, press, clockTimer;
  let live = true, drawScene, frame = 0;

  function setTime(value) {
    if (minutes === value) return;
    minutes = value;
    // Only the display wraps. Motion can cross midnight in either direction.
    const time = wrap(value), hours = time/60;
    const dark = ease(Math.max(0,Math.min(1,(Math.abs(hours-13)-4)/4)));
    const turn = Math.PI*(hours-6)/12, side = -Math.cos(turn);
    darkness.value = dark;
    sunDir.value[0] = .74*side;
    root.classList.toggle('night', dark >= .5);
    root.classList.toggle('day', dark < .5);
    const sky = skyColors[Math.round(256*dark)];
    root.style.setProperty('--dark', dark);
    root.style.setProperty('--sky', sky);
    root.style.setProperty('--t', time/DAY);
    root.style.setProperty('--roll', (value/DAY).toFixed(5));
    root.style.setProperty('--side', side.toFixed(4));
    root.style.setProperty('--lift', Math.abs(Math.sin(turn)).toFixed(4));
    root.style.setProperty('--evening', hours > 13 || hours < 1 ? 1 : 0);
    if (themeColor && themeColor.content !== sky) themeColor.content = sky;

    const shown = formatTime(minuteOfDay(value));
    if (clock.textContent !== shown) clock.textContent = clock.dateTime = shown;
  }

  function invalidate() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function moveTo(value, decay = 0) {
    goal = value;
    const minute = minuteOfDay(goal);
    if (bar.getAttribute('aria-valuenow') !== String(minute)) {
      bar.setAttribute('aria-valuenow', minute);
      bar.setAttribute('aria-valuetext', formatTime(minute));
    }
    if (decay && !media.matches && goal !== minutes) {
      roll = {decay, previous:roll?.previous ?? performance.now()};
      invalidate();
    } else {
      roll = undefined;
      if (minutes === goal) return;
      setTime(goal);
      if (drawScene) invalidate();
    }
  }
  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    if (roll) {
      const dt = Math.min(.2,Math.max(0,now-roll.previous)/1000);
      roll.previous = now;
      let step = (goal-minutes)*(1-Math.exp(-dt/roll.decay));
      if (live) step = Math.max(-900*dt,Math.min(900*dt,step));
      const next = minutes+step;
      setTime(Math.abs(goal-next) < .4 ? goal : next);
      if (minutes === goal) roll = undefined;
      else invalidate();
    }
    drawScene?.(now);
  }

  function syncClock(returning = false) {
    clearTimeout(clockTimer);
    if (!live || press) return;
    const now = new Date();
    const local = now.getHours()*60 + now.getMinutes() + now.getSeconds()/60;
    // Pick the shortest path once. Refreshes stay near that destination.
    const from = returning ? minutes : goal ?? local;
    const nearest = local + DAY*Math.round((from-local)/DAY);
    moveTo(nearest, returning || roll ? .3 : 0);
    if (!document.hidden) clockTimer = setTimeout(syncClock,2000);
  }
  function choose(value, decay) {
    if (live) {
      live = false;
      clearTimeout(clockTimer);
      nowButton.setAttribute('aria-pressed', false);
    }
    moveTo(value,decay);
  }
  nowButton.addEventListener('click', () => {
    if (press) return;
    if (!live) {
      live = true;
      nowButton.setAttribute('aria-pressed', true);
    }
    syncClock(true);
  });
  media.addEventListener('change', () => {
    if (media.matches && roll) moveTo(goal);
  });

  bar.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || press || (e.pointerType === 'mouse' && e.ctrlKey)) return;
    bar.setPointerCapture(e.pointerId);
    clearTimeout(clockTimer);
    press = {id:e.pointerId, x:e.clientX, y:e.clientY, from:minutes, caught:!!roll,
      drag:false, trail:[[e.timeStamp,e.clientX]]};
    if (roll) choose(minutes);
  });
  bar.addEventListener('pointermove', e => {
    if (e.pointerId !== press?.id) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return cancelPress(e);
    const dx = e.clientX-press.x, dy = e.clientY-press.y;
    if (!press.drag && (Math.abs(dx) < 4 || Math.abs(dy) > Math.abs(dx))) return;
    if (e.clientX === press.trail.at(-1)[1]) return;
    press.drag = true;
    press.trail = press.trail.filter(([t]) => e.timeStamp-t < 100);
    press.trail.push([e.timeStamp,e.clientX]);
    choose(press.from-dx*PER_PX);
  });
  bar.addEventListener('pointerup', e => {
    if (e.pointerId !== press?.id) return;
    const {drag,caught,trail,from,x:origin,y} = press;
    press = undefined;
    if (!drag) {
      if (caught) return;
      if (e.timeStamp-trail[0][0] > 500 || Math.abs(e.clientY-y) > 10) return syncClock();
      const box = bar.getBoundingClientRect();
      choose(minutes+(e.clientX-box.left-box.width/2)*PER_PX,.22);
      return;
    }
    moveTo(from-(e.clientX-origin)*PER_PX);
    // A brief hold at the end of a fast drag should leave the strip in place.
    if (media.matches || e.timeStamp-trail.at(-1)[0] > 50) return;
    const recent = trail.filter(([t]) => e.timeStamp-t < 100);
    if (recent.length < 2) return;
    const [t,x] = recent[0];
    const speed = (x-e.clientX)*PER_PX/Math.max(.016,(e.timeStamp-t)/1000);
    choose(minutes+Math.max(-2*DAY,Math.min(2*DAY,speed*.45)),.45);
  });
  function cancelPress(e) {
    if (e.pointerId !== press?.id) return;
    press = undefined;
    if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
    syncClock();
  }
  bar.addEventListener('pointercancel',cancelPress);
  bar.addEventListener('lostpointercapture',cancelPress);
  bar.addEventListener('wheel', e => {
    if (e.ctrlKey || press) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? bar.clientWidth : 1;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!delta) return;
    e.preventDefault();
    choose((live ? minutes : goal)+delta*unit*PER_PX*.6,.08);
  }, {passive:false});
  const steps = {ArrowLeft:-15, ArrowDown:-15, ArrowRight:15, ArrowUp:15, PageDown:-60, PageUp:60};
  bar.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || press || !Object.hasOwn(steps,e.key)) return;
    e.preventDefault();
    choose((live ? minutes : goal)+steps[e.key],.1);
  });

  function pause() {
    clearTimeout(clockTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    press = undefined;
  }
  function resume() {
    if (document.hidden) return;
    if (roll) roll.previous = performance.now();
    syncClock();
    if (roll || drawScene) invalidate();
  }
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',resume);
  syncClock();
  document.querySelector('.sky-controls').hidden = false;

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
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, stencil: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true, stencil: true });
    stage.prepend(canvas);
    function buildWorld() {
      const scene = new T.Scene();
      const events = new AbortController();
      const listen = (target, name, handler) => target.addEventListener(name, handler, { signal: events.signal });
      let entered = 0, selected, gesture, reaction, previous = 0, elapsed = 0;
      const spin = new T.Vector2();
      const tiltLimit = T.MathUtils.degToRad(14);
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

      // XYZ applies local yaw before screen-relative tilt. Never accumulate roll.
      function rotateLand(dx,dy) {
        land.rotation.y += dx;
        const tilt = land.rotation.x + dy;
        land.rotation.x = T.MathUtils.clamp(tilt,-tiltLimit,tiltLimit);
        if (tilt !== land.rotation.x) spin.y = 0;
      }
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
          if (node.isInstancedMesh) node.dispose();
          node.geometry?.dispose();
          if (Array.isArray(node.material)) node.material.forEach(mat => materials.add(mat));
          else if (node.material) materials.add(node.material);
        });
        materials.forEach(material => material.dispose());
        scene.clear();
        renderer.renderLists.dispose();
      };

      const tau = Math.PI * 2;
      const palette = (day, night = day) => [new T.Color(day), new T.Color(night)];
      const grass = palette('#a7c878', '#547487');
      const sand = palette('#efd39e', '#c1bec0');
      const stone = palette('#ab8291', '#626681');
      const pine = palette('#438979', '#448994');
      const cream = palette('#fff0ce', '#cde8ee');
      const brass = palette('#ffcd70', '#d0f2ff');
      const ink = palette('#273043');

      // Local grain stays on the paper as the light moves.
      const stock = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: {dark:darkness, sunDir},
        vertexShader: `
          uniform float dark;
          uniform vec3 sunDir;
          attribute vec3 tint, nightTint;
          varying vec3 color, paper;
          void main() {
            vec3 n = normalize(mat3(modelMatrix) * normal);
            float key = 0.37 + 0.63 * dot(n, normalize(sunDir));
            vec3 light = mix(vec3(.34,.42,.61),vec3(1.09,1.04,.97),key);
            light *= 1. + 4.*dark*(1.-dark)*vec3(.09,.005,-.075);
            color = mix(tint,nightTint,dark) * light;
            #ifdef FLAME
              color = mix(tint,nightTint,dark) * (.86 + .34*key);
            #endif
            #ifdef LUMINOUS
              color += dark*nightTint*.45;
            #endif
            paper = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }`,
        fragmentShader: `
          uniform float starOpacity;
          #if defined(COTTAGE) || defined(FOOT_COUNT)
            uniform float dark, doorLight;
          #endif
          varying vec3 color, paper;
          #ifdef FOOT_COUNT
            uniform vec4 feet[FOOT_COUNT];
            uniform mat4 toCottage;
            uniform vec3 firePool;
            uniform float firelight;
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
            float glow = 1.-smoothstep(.21,1.41,distance(paper.xz,firePool.xy)/firePool.z);
            gl_FragColor.rgb += vec3(1.,.39,.055)*glow*glow*firelight*(.23+.88*dark);
            // Project the open doorway onto the actual island surface, including the rim.
            vec3 local = (toCottage * vec4(paper,1.)).xyz;
            float reach = max(0.,local.z-.43);
            float spread = .21 + .34*reach;
            float opening = smoothstep(-spread-.07,-spread+.07,local.x)
                          * (1.-smoothstep(spread-.08,spread+.08,local.x));
            float pool = opening * smoothstep(.4,.57,local.z) * (1.-smoothstep(.1,1.12,reach));
            gl_FragColor.rgb += vec3(1.,.56,.14)*pool*doorLight*(.34+.71*dark);
            #endif
            #ifdef COTTAGE
            vec3 wall = vec3(paper.xy,abs(paper.z));
            float halo = 1.-smoothstep(.12,.42,distance(wall,vec3(0.,.975,.45)));
            vec3 nearest = vec3(0.,clamp(paper.y,.08,.46),.46);
            float spill = 1.-smoothstep(.18,.51,distance(paper,nearest));
            float warmth = halo*halo*.78 + spill*spill*doorLight*.65;
            gl_FragColor.rgb += vec3(1.,.52,.12)*warmth*(.29+.78*dark);
            #endif
            #ifdef STARS
              gl_FragColor.a = starOpacity;
            #endif
            #include <colorspace_fragment>
          }`
      });

      // ShaderMaterial.clone copies uniforms, but the whole island shares one sky.
      function clonePaper(source) {
        const copy = source.clone();
        copy.uniforms.dark = darkness;
        copy.uniforms.sunDir = sunDir;
        return copy;
      }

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
      function object(x,z,yaw,name,url,height) {
        const node = group(land,x,.012,z);
        node.rotation.y = yaw;
        destinations.set(node,{name,url,node,height});
        return node;
      }

      // Stamp the visible paper into the stencil, then print a narrow margin
      // around its silhouette. Adjacent folds and moving pieces share one edge.
      const printed = clonePaper(stock);
      printed.stencilWrite = true;
      printed.stencilRef = 1;
      printed.stencilZPass = T.ReplaceStencilOp;
      const marginPaper = new T.ShaderMaterial({
        side:T.DoubleSide, depthWrite:false, stencilWrite:true, stencilRef:1,
        stencilFunc:T.NotEqualStencilFunc, uniforms:{dark:darkness},
        vertexShader:`
          void main() {
            float a = float(gl_InstanceID)*0.52359878;
            vec4 p = modelViewMatrix*vec4(position,1.);
            p.xy += .039*vec2(cos(a),sin(a));
            gl_Position = projectionMatrix*p;
          }`,
        fragmentShader:`
          uniform float dark;
          void main() {
            gl_FragColor = vec4(mix(vec3(1.,.96,.85),vec3(.76,.93,1.),dark),1.);
            #include <colorspace_fragment>
          }`
      });
      function cutout(parent,build,material=printed) {
        const mesh = sheet(parent,build);
        mesh.material = material;
        mesh.renderOrder = 1;
        const margin = new T.InstancedMesh(mesh.geometry,marginPaper,12);
        margin.renderOrder = 2;
        mesh.add(margin);
        return mesh;
      }

      // Join horizontal polygon rings, tapering to a point at either end.
      function fold(tri,x,y,z,rows,n,hue,phase=0) {
        let last, lastWidth;
        for (const [h,w,d=w,offset=0] of rows) {
          const ring = Array.from({length:n},(_,i) => {
            const a = phase+i*tau/n;
            return [x+offset+w*Math.cos(a),y+h,z+d*Math.sin(a)];
          });
          if (last) ring.forEach((p,i) => {
            const j=(i+1)%n;
            if (lastWidth) tri(last[i],p,last[j],hue);
            if (w) tri(p,ring[j],last[j],hue);
          });
          last=ring;
          lastWidth=w;
        }
      }

      const cottage = object(-2.24,.46,.32,'tbh.vc','https://tbh.vc',1.89);
      cottage.scale.setScalar(.93);
      const roof = palette('#eb503a','#ac5478');
      const trim = palette('#993938','#653956');
      const teal = palette('#238984','#43678b');
      const windowLight = palette('#ffb442','#ffdc86');
      const luminous = clonePaper(printed);
      luminous.defines = { LUMINOUS:true };

      const doorLight = {value:0};
      const walls = clonePaper(printed);
      walls.defines = { COTTAGE:true };
      walls.uniforms.doorLight = doorLight;
      function circle(x,y,r) {
        return Array.from({length:24},(_,i)=>[x+r*Math.cos(i*tau/24),y+r*Math.sin(i*tau/24)]);
      }
      function arch(x,y,r) {
        const points = [[x-r,y],[x+r,y]];
        for (let i=0;i<=14;i++) {
          const a=i*Math.PI/14;
          points.push([x+r*Math.cos(a),y+.4+r*Math.sin(a)]);
        }
        return points;
      }
      cutout(cottage,(_,panel,rect) => {
        // Seat the walls on the plinth without coincident side faces.
        panel([[-.52,.08],[.52,.08],[.52,.8],[0,1.41],[-.52,.8]],-.41,.41,[0,.63,.42],cream);
        // Overlapping folded courses flare out a little at the eaves.
        const courses = [[0,1.55],[.22,1.28],[.445,1.015],[.69,.78]];
        const tile = palette('#fc6741','#c6617c');
        for (const side of [-1,1]) {
          for (let i=1;i<courses.length;i++) {
            const [x,y]=courses[i-1], [u,v]=courses[i];
            const slope = [[side*x,y-.135],[side*u,v-.112],[side*u,v],[side*x,y]];
            panel(side<0 ? slope.reverse() : slope,-.52,.52,
              [side*(x+u)/2,(y+v)/2-.06,.532],trim,i===2 ? tile : roof);
          }
          panel(circle(0,.975,.193),side*.408,side*.439,[0,.975,side*.445],bark);
          rect(-.016,.82,.032,.31,side*.477,side*.02,bark);
          rect(-.155,.959,.31,.032,side*.484,side*.02,bark);
        }
        panel([[-.087,1.467],[0,1.43],[.087,1.467],[.047,1.55],[0,1.575],[-.047,1.55]],
          -.54,.54,[0,1.51,.545],trim,tile);
        rect(-.44,.96,.211,.49,-.06,.215,trim);
        rect(-.466,1.36,.263,.053,-.035,.27,bark);
        rect(-.48,1.412,.29,.093,-.023,.294,roof);
        rect(-.428,1.503,.183,.013,-.075,.19,ink);
        rect(-.535,0,1.07,.08,.425,.85,bark);
        rect(-.315,0,.63,.062,.625,.21,sand);
        panel(arch(0,.055,.251),.416,.438,[0,.32,.441],bark);
      },walls);
      cutout(cottage,(_,panel) => {
        panel(arch(0,.065,.202),.442,.451,[0,.38,.455],windowLight);
        for (const side of [-1,1]) {
          panel(circle(0,.975,.152),side*.445,side*.456,[0,.975,side*.46],windowLight);
        }
      },luminous);
      const door = group(cottage,-.21,.065,.474);
      cutout(door,(_,panel,rect) => {
        panel(arch(.21,0,.21),-.014,.014,[.21,.35,.025],teal);
        rect(.112,.355,.196,.047,.043,.024,brass);
        rect(.138,.37,.144,.015,.048,.008,bark);
        panel(circle(.334,.227,.039),.018,.059,[.334,.227,.079],brass);
      });

      const cluster = object(.49,-.73,-.14,'GitHub','https://github.com/kimjustind',1.59);
      cluster.scale.setScalar(.72);
      const caps = [];
      for (const [x,z,size,lean] of [[0,-.18,1,-.1],[-.5,.36,.54,.16],[.55,.48,.59,-.18]]) {
        const stem = group(cluster,x,0,z);
        stem.scale.setScalar(size);
        // Lean the stalk above a level foot. Leave room for each cap to bounce.
        const stalk = [[0,0],[0,.21],[.25,.19],[.72,.115],[.95,0]]
          .map(([h,r]) => [h,r,r,-h*Math.sin(lean)]);
        cutout(stem,tri => fold(tri,0,0,0,stalk,8,cream));
        const cap = group(stem,-.72*Math.sin(lean),.72,0);
        cap.rotation.z = lean;
        caps.push(cap);
        cutout(cap,tri => {
          const hue = palette(size===1 ? '#9853c4' : '#cf72b8','#45cde4');
          fold(tri,0,0,0,[[-.04,0],[0,.57],[.12,.57],[.43,.36],[.55,.19],[.58,0]],10,hue);
          // Small diamond spots sit on the sloped faces of the cap.
          for (let i=0;i<10;i++) {
            const a=(i+.5)*tau/10, c=Math.cos(a), s=Math.sin(a);
            const h=i%2 ? .22 : .33, r=i%2 ? .055 : .082;
            function point(u,v) {
              const radius=(.57-(h+v-.12)*.21/.31)*Math.cos(tau/20)+.005;
              return [radius*c-u*s,h+v,radius*s+u*c];
            }
            const l=point(-r,0), b=point(0,-r), t=point(0,r), right=point(r,0);
            tri(l,t,right,cream); tri(l,right,b,cream);
          }
        },luminous);
      }

      const fire = object(2.12,.5,-.12,'LinkedIn','https://www.linkedin.com/in/kimjustind/',1.94);
      fire.scale.setScalar(.688);
      const firelight = {value:1};
      const timber = palette('#754024','#5d3840');
      const splitWood = palette('#a9602b','#9b5030');
      const endGrain = palette('#99552c','#814334');
      cutout(fire,tri => {
        // Broad split faces and uneven ends keep the low stack readable in silhouette.
        function log(x,z,angle,halfLength,width,base,height,tilt) {
          const c=Math.cos(angle), s=Math.sin(angle);
          const section=[[-.72,0],[.62,0],[1,.46],[.52,1],[-.63,.95],[-1,.39]];
          function end(side) {
            return section.map(([u,v])=>{
              const along=side*halfLength+(v-.5)*.065+side*u*.042;
              const across=u*width;
              return [x+c*along-s*across,base+height*v+side*tilt,z+s*along+c*across];
            });
          }
          const left=end(-1), right=end(1);
          left.forEach((a,i)=>{
            const j=(i+1)%left.length;
            const hue=i===3 ? splitWood : timber;
            tri(a,right[i],right[j],hue);
            tri(a,right[j],left[j],hue);
          });
          for (let i=1;i<left.length-1;i++) {
            tri(left[0],left[i],left[i+1],endGrain);
            tri(right[0],right[i+1],right[i],endGrain);
          }
        }
        log(-.24,.02,1.08,.59,.216,0,.265,0);
        log(.25,.045,1.31,.53,.23,0,.245,0);
        log(-.04,-.22,.17,.68,.18,.232,.205,.018);
        log(.01,.19,-.24,.79,.20,.236,.222,-.014);
      });

      const flamePaper = clonePaper(printed);
      flamePaper.defines = { FLAME:true };
      const vermilion = palette('#f44724','#ff5226');
      const orange = palette('#ff8123','#ff9024');
      const yellow = palette('#ffe05b','#ffeb85');
      // Taper each folded tongue about its base so the flames stay on the logs.
      const flames = [
        [0,0,1.16,.34,-.15,vermilion],
        [-.255,.035,.72,.19,-.10,orange],
        [.245,-.015,.83,.195,.112,orange],
        [0,.225,.74,.24,.1,orange],
        [0,-.225,.71,.24,-.08,orange],
        [.015,.34,.565,.18,-.085,yellow],
        [-.015,-.34,.56,.18,.075,yellow]
      ].map(([x,z,h,r,bend,hue]) => {
        const tongue = group(fire,x,.33,z);
        cutout(tongue,tri=>fold(tri,0,0,0,[
          [0,0],[.2*h,r*.91,r*.78],[.4*h,r,r*.82],
          [.66*h,r*.56,r*.52,-bend*.27],[h,0,0,bend]
        ],7,hue,.28),flamePaper);
        return tongue;
      });
      const embers = group(fire);
      for (let i=0;i<6;i++) {
        const fleck = sheet(embers,tri=>fold(tri,0,0,0,
          [[-.083,0],[0,.049],[.083,0]],4,i%2 ? yellow : orange));
        fleck.material = flamePaper;
      }
      // Hold only the folded flames at 3 fps. Sparks and reflected light
      // follow the scene clock, including during the hover transition.
      let stoke = 0;
      function firePose(active,dt) {
        const time = media.matches ? 0 : elapsed;
        const target = active ? 1 : 0;
        stoke = media.matches ? target : T.MathUtils.damp(stoke,target,8,dt);
        const flicker = t => .056*Math.sin(6*t)+.032*Math.sin(10.7*t);
        firelight.value = 1+stoke*.48+flicker(time);
        const poseTime = Math.floor(time*3)/3;
        const height = 1+.17*target+flicker(poseTime);
        flames.forEach((tongue,i) => {
          const phase = poseTime*(5.3+i*.51)+i*2.4;
          tongue.scale.y = height+.068*Math.sin(phase);
          tongue.rotation.z = .09*Math.sin(phase*.76)+.045*Math.sin(phase*1.6);
        });
        embers.children.forEach((fleck,i) => {
          const t = (time*(.63+.046*i)+i*.37)%1;
          const drift = .18*Math.sin(t*4+i*2.7)+.075*Math.sin(8*t+i);
          fleck.position.set(drift+(i%2 ? -.28 : .28),1.04+t*(.9+.12*stoke),.11*Math.cos(i*3));
          fleck.scale.setScalar(Math.sin(Math.PI*t)*(i<3 ? .94+.22*stoke : stoke));
          fleck.rotation.z = .7*Math.sin(5*t+i);
        });
      }

      let doorProgress = 0;
      function woodlandPose(dt) {
        const t = media.matches ? 0 : elapsed-entered;
        const active = node => selected?.node===node;
        const target = active(cottage) ? 1 : 0;
        doorProgress = media.matches ? target : T.MathUtils.clamp(doorProgress+(target ? dt : -dt)/.38,0,1);
        door.rotation.y = -1.58*ease(doorProgress);
        doorLight.value = 1-Math.cos(door.rotation.y);
        firePose(active(fire),dt);
        caps.forEach((cap,i) => {
          const bounce = Math.max(0,Math.min(1,(t-i*.11)/.41));
          cap.position.y = .72+(active(cluster) ? media.matches ? .075 : .16*Math.sin(Math.PI*bounce) : 0);
        });
      }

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
        const paper = clonePaper(stock);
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
        new T.Vector4(node.position.x,node.position.z,url ? .78*node.scale.x : .63,0));
      for (const [x,z,size] of roots) feet.push(new T.Vector4(x,z,size*.68,0));
      const lawn = clonePaper(stock);
      lawn.uniforms.feet = {value:feet};
      cottage.updateMatrix();
      lawn.uniforms.toCottage = {value:cottage.matrix.clone().invert()};
      lawn.uniforms.doorLight = doorLight;
      lawn.uniforms.firePool = {value:new T.Vector3(fire.position.x,fire.position.z,fire.scale.x)};
      lawn.uniforms.firelight = firelight;
      lawn.defines = { FOOT_COUNT: feet.length };
      ground.material = [stock,lawn];
      ground.geometry.addGroup(0,turfCount,1);
      ground.geometry.addGroup(turfCount,ground.geometry.attributes.position.count-turfCount,0);

      const ray = new T.Raycaster();
      const mouse = new T.Vector2();
      const solids = [];
      land.traverse(mesh => {
        if (mesh.isMesh && mesh.material !== marginPaper && mesh.parent !== spark && mesh.parent !== embers) solids.push(mesh);
      });
      function hit(e) {
        const box = canvas.getBoundingClientRect();
        mouse.set((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2);
        scene.updateMatrixWorld(true);
        ray.setFromCamera(mouse,camera);
        const first = ray.intersectObjects(solids,false)[0];
        for (let node=first?.object.parent;node;node=node.parent) {
          if (destinations.has(node)) return destinations.get(node);
        }
      }
      const projected = new T.Vector3();
      function select(target) {
        if (target !== selected) { entered = elapsed; invalidate(); }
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
        projected.set(0,selected.height,0);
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
        // Cancel the island's yaw while sharing its tilt.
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
        const seconds = previous ? (now-previous)/1000 : 0;
        const dt = Math.min(.05,seconds);
        previous = now;
        if (spin.lengthSq()) {
          // Integrate exponential friction so a flick travels equally far at any frame rate.
          const decay = Math.exp(-4.5*seconds);
          const travel = (1-decay)/4.5;
          rotateLand(spin.x*travel,spin.y*travel);
          spin.multiplyScalar(decay);
          if (spin.lengthSq()<.02**2) spin.set(0,0);
        }
        elapsed += dt;
        land.position.y = media.matches ? 0 : .063*Math.sin(elapsed*1.12);
        if (reaction && !media.matches) {
          reaction.age += dt;
          if (reaction.age >= beats[reaction.kind].at(-1)[0]) {
            reaction = queued;
            queued = undefined;
          }
        }
        sky.visible = darkness.value > 0;
        if (sky.visible) skyPose(media.matches ? 0 : elapsed);
        woodlandPose(dt);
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
        spin.set(0,0);
        const target = hit(e);
        gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,target,
          lastTime:e.timeStamp,speed:new T.Vector2(),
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
          const scale = Math.PI/Math.min(canvas.clientWidth,canvas.clientHeight);
          const tilt = dy*scale*.35;
          rotateLand(dx*scale,tilt);
          const ms = Math.max(1,e.timeStamp-gesture.lastTime);
          const weight = 1-Math.exp(-ms/40);
          gesture.speed.x += (dx*scale*1000/ms-gesture.speed.x)*weight;
          gesture.speed.y += (tilt*1000/ms-gesture.speed.y)*weight;
          gesture.x = e.clientX;
          gesture.y = e.clientY;
          gesture.lastTime = e.timeStamp;
          invalidate();
        }
      });
      listen(canvas,'pointerup',e => {
        if (e.pointerId !== gesture?.id) return;
        const {drag,target,alreadySelected,speed,lastTime} = gesture;
        gesture=null;
        if (drag) {
          select(null);
          // Holding still before release lets the visitor place the island precisely.
          const freshness = Math.max(0,1-(e.timeStamp-lastTime)/100);
          if (!media.matches) spin.copy(speed).clampLength(0,5).multiplyScalar(freshness);
          return;
        }
        const end=hit(e);
        select(end);
        if (!end || end !== target) return;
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
        spin.set(0,0);
        clearTimeout(resetTimer);
        reaction=queued=undefined;
        invalidate();
      });
      listen(document,'visibilitychange',() => {
        previous=0;
        if (document.hidden) {
          spin.set(0,0);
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
