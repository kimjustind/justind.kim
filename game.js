// Justin Kim's paper island. All coordinates, folds and surface colors are authored here.
(async () => {
  'use strict';
  const hour = new Date().getHours();
  const night = hour < 7 || hour >= 19;
  document.body.classList.add(night ? 'night' : 'day');
  if (night) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#101b30');
  const stage = document.querySelector('#island-scene');
  if (!stage) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  const label = document.querySelector('#object-label');
  const media = matchMedia('(prefers-reduced-motion: reduce)');

  try {
    const T = await import('https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    stage.prepend(canvas);
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-5, 5, 4, -4, 0.1, 60);
    camera.position.set(0, 8.5, 17);
    camera.lookAt(0, 0.55, 0);
    camera.updateMatrixWorld();
    const group = (parent, x = 0, y = 0, z = 0) => {
      const node = new T.Group();
      parent.add(node);
      node.position.set(x, y, z);
      return node;
    };
    const land = group(scene);
    const tau = Math.PI * 2;
    const palette = (day, dark) => night ? dark : day;
    const grass = palette('#a7c878', '#849aa7');
    const sand = palette('#efd39e', '#c1bec0');
    const stone = palette('#ab8291', '#626681');
    const pine = palette('#438979', '#557b8b');
    const cream = palette('#fff0ce', '#cde8ee');
    const coral = palette('#e26e58', '#81c4db');
    const leather = palette('#c48748', '#89a9c8');
    const brass = palette('#ffcd70', '#d0f2ff');
    const ink = '#273043';

    // Baked facet colors use a fixed upper-left light. Local grain stays on the
    // paper during rotation. Barycentric coordinates give subpixel printed scores.
    const stock = new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `
        attribute vec3 tint, bary;
        varying vec3 color, corner, paper;
        void main() {
          vec3 n = normalize(mat3(modelMatrix) * normal);
          float light = 0.83 + 0.23 * dot(n, normalize(vec3(-0.5,0.85,0.6)));
          color = tint * light;
          corner = bary;
          paper = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec3 color, corner, paper;
        void main() {
          vec3 score = smoothstep(vec3(0.), fwidth(corner)*0.88, corner);
          float crease = 1. - min(score.x,min(score.y,score.z));
          vec3 cell = floor(paper * 104.);
          float grain = fract(sin(dot(cell,vec3(17.1,61.7,29.3)))*4375.8);
          gl_FragColor = vec4(color*(1.-0.17*crease+0.035*(grain-0.5)),1.);
          #include <colorspace_fragment>
        }`
    });

    // Each independently moving piece gets one mesh, even when assembled from
    // several sheets. Front relief and the contrasting cut edge survive a full turn.
    function sheet(parent, build) {
      const positions = [], colors = [], corners = [];
      let face = 0;
      function tri(a, b, c, hue) {
        positions.push(...a, ...b, ...c);
        const color = new T.Color(hue).multiplyScalar(0.96 + 0.08 * Math.sin(++face * 2.4));
        for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
        corners.push(1,0,0, 0,1,0, 0,0,1);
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
      for (const [key, values] of [['position',positions],['tint',colors],['bary',corners]]) {
        geom.setAttribute(key,new T.Float32BufferAttribute(values,3));
      }
      geom.computeVertexNormals();
      const mesh = new T.Mesh(geom,stock);
      parent.add(mesh);
      return mesh;
    }

    // Irregular nested contours form a turf lid, a narrow reveal of pale
    // stock, a sandy hem and a deep accordion pleat under the island.
    sheet(land, tri => {
      const radii = [1,.98,1.04,.96,1.03,.99,.94,1.02,.97,1.04,.95,1];
      function ring(size, y, ripple = 0, twist = 0) {
        return radii.map((r,i) => {
          const a = -tau*i/radii.length + twist;
          return [3.6*r*size*Math.cos(a), y+ripple*Math.sin(i*2.1), 2.3*r*size*Math.sin(a)];
        });
      }
      const rows = [ring(.83,0), ring(.95,-.14,.035), ring(1,-.19,.035),
        ring(.99,-.25,.035), ring(.9,-.63,.13,.05), ring(.57,-1.17,.19,-.09)];
      const hues = [grass,sand,cream,sand,stone];
      radii.forEach((_,i) => {
        const j = (i+1)%radii.length;
        tri([-.32,.015,-.27],rows[0][i],rows[0][j],grass);
        rows.slice(1).forEach((row,k) => {
          tri(rows[k][j],rows[k][i],row[i],hues[k]);
          tri(rows[k][j],row[i],row[j],hues[k]);
        });
        tri(rows[5][j],rows[5][i],[.28,-1.84,.16],stone);
      });
    });

    function fir(x,z,size,turn) {
      const tree = group(land,x,0,z);
      tree.scale.setScalar(size);
      tree.rotation.y = turn;
      sheet(tree,(tri,panel,rect) => {
        rect(-.075,0,.15,.63,.08,.16,leather);
        for (const [base,width,height] of [[.36,.61,1.14],[.88,.48,1],[1.32,.34,.88]]) {
          const hem = Array.from({length:8},(_,i) => {
            const r = width*(i%2 ? .55 : 1);
            return [r*Math.cos(i*tau/8),base+(i%2)*.17,r*Math.sin(i*tau/8)];
          });
          hem.forEach((a,i) => {
            const b = hem[(i+1)%8];
            tri(b,a,[-.05,base+height,.03],pine);
            tri(a,b,[0,base+.20,0],grass);
          });
        }
      });
    }
    fir(-2,-.83,.88,.34);
    fir(-1.15,-1.34,1.21,.08);
    fir(1.71,-1.04,.79,-.21);

    const destinations = new Map();
    function object(x,z,yaw,name,url,build) {
      const node = group(land,x,.012,z);
      node.rotation.y = yaw;
      const mesh = sheet(node,build);
      destinations.set(mesh,{name,url,node});
      return node;
    }
    object(-2.03,.61,.18,'tbh.vc','https://tbh.vc',(tri,panel,rect) => {
      rect(-.082,0,.164,.84,.08,.16,leather);
      // Faceted barrel, raised semaphore and an envelope tucked under the lip.
      panel([[-.42,.70],[.42,.70],[.42,1.12],[.25,1.34],[-.23,1.34],[-.42,1.14]],
        -.34,.27,[-.1,1.08,.31],coral);
      rect(-.28,1.02,.56,.072,.33,.035,ink);
      panel([[-.22,.81],[.22,.85],[.20,1.055],[-.24,1.02]],.332,.34,[0,.91,.352],cream);
      rect(.39,1,.055,.55,.04,.055,brass);
      rect(.42,1.39,.24,.16,.04,.055,coral);
    });
    object(.28,-.61,-.11,'GitHub','https://github.com/kimjustind',(tri,panel,rect) => {
      panel([[-.50,.12],[.5,.12],[.5,1.13],[.4,1.23],[-.42,1.23],[-.50,1.14]],
        -.38,.23,[.34,.33,.26],cream);
      rect(-.365,.49,.73,.58,.284,.025,ink);
      panel([[-.23,.88],[-.12,.79],[-.23,.68],[-.27,.72],[-.19,.79],[-.27,.85]],
        .29,.3,[-.17,.79,.306],grass);
      rect(-.07,.69,.18,.045,.30,.012,grass);
      rect(.02,.28,.32,.042,.28,.02,ink);
      rect(-.54,.018,1.08,.14,.62,.71,cream);
      for (const z of [.33,.46]) for (let k=0;k<6;k++) {
        rect(-.41+k*.14,.157,.105,.027,z,.085,pine);
      }
    });
    object(2.01,.53,-.24,'LinkedIn','https://www.linkedin.com/in/kimjustind/',(tri,panel,rect) => {
      rect(-.26,.75,.10,.35,.07,.14,leather);
      rect(.16,.75,.10,.35,.07,.14,leather);
      rect(-.26,1.05,.52,.095,.07,.14,brass);
      panel([[-.56,.04],[.54,.04],[.60,.14],[.56,.84],[-.53,.84],[-.60,.15]],
        -.20,.21,[.39,.25,.24],leather);
      panel([[-.55,.84],[-.49,.57],[0,.39],[.49,.57],[.55,.84]],
        .22,.25,[0,.60,.285],palette('#aa6640','#6f8fae'));
      rect(-.078,.38,.156,.15,.29,.035,brass);
    });
    const blob = object(-.42,1.23,.06,'',null,(tri,panel) => {
      const outline = [[-.42,.16],[-.29,.04],[.16,0],[.38,.13],[.47,.38],[.40,.65],
        [.19,.87],[.015,1.11],[-.09,.90],[-.34,.71],[-.47,.46]];
      panel(outline,-.22,.16,[-.13,.49,.345],ink,'#1d2233');
      for (const x of [-.16,.14]) {
        const eye = Array.from({length:8},(_,i) => [x+.086*Math.cos(i*tau/8),.49+.14*Math.sin(i*tau/8)]);
        panel(eye,.35,.375,[x,.50,.396],'#f1f7ff');
      }
    });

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
    const spark = star(land,0,0,0,.23,brass,5);
    spark.visible = false;
    if (night) {
      const moon = group(scene,2.32,2.41,-1.6);
      moon.rotation.z = -.28;
      sheet(moon,tri => {
        // Join two arcs at the horns. A raised spine follows the crescent.
        let prev;
        for (let i=0;i<=8;i++) {
          const t=i/8, bow=Math.sin(t*Math.PI), y=.62-t*1.24;
          const x=.21-.68*bow, inner=.21-.32*bow;
          const row=[[x,y,0],[(x+inner)/2,y,.13*bow],[inner,y,0],[x,y,-.043],[inner,y,-.043]];
          if (prev) for (const [a,b] of [[0,1],[1,2],[2,4],[4,3],[3,0]]) {
            tri(prev[a],row[a],row[b],cream);
            tri(prev[a],row[b],prev[b],cream);
          }
          prev=row;
        }
      });
      for (const [x,y,r] of [[-3.5,1.8,.12],[-2.7,2.8,.18],[-.5,2.95,.10],
        [.83,2.84,.14],[3.44,1.46,.13],[-3.24,.35,.10]]) star(scene,x,y,-2,r,cream);
    } else {
      function cloud(x,y,z,size) {
        const node = group(scene,x,y,z);
        node.scale.setScalar(size);
        sheet(node,(_,panel) => {
          panel([[-1,.05],[-.83,-.14],[.73,-.14],[.97,.02],[.87,.24],[.55,.3],
            [.38,.55],[.05,.62],[-.21,.51],[-.32,.32],[-.56,.38],[-.81,.27]],
            -.19,0,[.04,.17,.24],'#fff6e7','#e1ebdf');
        });
      }
      cloud(-2.67,2.31,-1.9,.86);
      cloud(2.52,1.86,-2.3,.69);
    }

    // A feathered ellipse is a contact shadow in daylight and an ice halo
    // beneath each link at night. Its radius follows the foot of the model.
    for (const {node,url} of destinations.values()) {
      const glow = night && url;
      const shadow = new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{ pigment:{value:new T.Color(glow ? '#9ee7ff' : '#384538')} },
        vertexShader:'varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`uniform vec3 pigment; varying vec2 p;
          void main(){gl_FragColor=vec4(pigment,${glow ? '.52' : '.26'}*(1.-smoothstep(.06,.5,length(p))));
          #include <colorspace_fragment>
          }`
      }));
      shadow.rotation.x=-Math.PI/2;
      shadow.position.set(node.position.x,.024,node.position.z);
      shadow.scale.set(1.56,1.02,1);
      land.add(shadow);
    }

    const ray = new T.Raycaster();
    const mouse = new T.Vector2();
    const solids = [];
    scene.traverse(mesh => { if (mesh.material === stock && mesh.parent !== spark) solids.push(mesh); });
    function hit(e) {
      const box = canvas.getBoundingClientRect();
      mouse.set((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2);
      scene.updateMatrixWorld(true);
      ray.setFromCamera(mouse,camera);
      const first = ray.intersectObjects(solids,false)[0];
      return first && destinations.get(first.object);
    }
    let selected, gesture, reaction, frame = 0, previous = 0, elapsed = 0;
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

    const rest = blob.position.clone();
    function pose() {
      blob.position.copy(rest);
      blob.rotation.set(0,.06,0);
      blob.scale.setScalar(1);
      spark.visible = false;
      if (!reaction) return;
      const t = media.matches ? .48 : Math.min(1,reaction.age/.72);
      const lift = Math.sin(Math.PI*t);
      if (reaction.kind === 0) {
        blob.position.y += lift*(media.matches ? .22 : .76);
        blob.scale.set(1-.10*lift,1+.15*lift,1);
      } else if (reaction.kind === 1) {
        blob.rotation.y += media.matches ? .69 : tau*t*t*(3-2*t);
        blob.rotation.z = .17*lift;
      } else {
        blob.rotation.z = -.25*lift;
        blob.scale.set(1+.14*lift,1-.15*lift,1);
        spark.visible = t>.18;
        spark.position.set(rest.x+.2+t*.96,rest.y+.50+.54*lift,rest.z+.31+t*.44);
        spark.rotation.z = -t*2;
        spark.scale.setScalar(media.matches ? 1 : lift);
      }
    }
    function draw(now) {
      frame = 0;
      if (document.hidden || gl.isContextLost()) return;
      const dt = previous ? Math.min(.05,(now-previous)/1000) : 0;
      previous = now;
      elapsed += dt;
      land.position.y = media.matches ? 0 : .063*Math.sin(elapsed*1.12);
      if (reaction && !media.matches) {
        reaction.age += dt;
        if (reaction.age >= .72) reaction = null;
      }
      pose();
      positionLabel();
      renderer.render(scene,camera);
      document.body.classList.add('scene-ready');
      if (!media.matches) invalidate();
    }
    function invalidate() {
      if (!frame && !document.hidden && !gl.isContextLost()) frame = requestAnimationFrame(draw);
    }
    let resetTimer;
    function poke() {
      clearTimeout(resetTimer);
      reaction = {kind:Math.floor(Math.random()*3),age:0};
      if (media.matches) resetTimer = setTimeout(() => { reaction=null; invalidate(); },190);
      invalidate();
    }

    canvas.style.touchAction='none';
    canvas.addEventListener('pointerdown',e => {
      if (!e.isPrimary || e.button !== 0 || gesture) return;
      const target = hit(e);
      gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,yaw:land.rotation.y,target,
        alreadySelected:selected === target,drag:false};
      canvas.setPointerCapture(e.pointerId);
      select(target);
    });
    canvas.addEventListener('pointermove',e => {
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
    canvas.addEventListener('pointerup',e => {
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
    canvas.addEventListener('pointercancel',cancelGesture);
    canvas.addEventListener('lostpointercapture',cancelGesture);
    canvas.addEventListener('pointerleave',e => {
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
      invalidate();
    }
    new ResizeObserver(resize).observe(canvas);
    media.addEventListener('change',() => {
      clearTimeout(resetTimer);
      reaction=null;
      invalidate();
    });
    document.addEventListener('visibilitychange',() => {
      previous=0;
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame=0;
        gesture=null;
        select(null);
      } else invalidate();
    });
    canvas.addEventListener('webglcontextlost',() => { select(null); document.body.classList.remove('scene-ready'); });
    canvas.addEventListener('webglcontextrestored',resize);
    resize();
  } catch {
    // The heading and ordinary anchors are available before enhancement.
    // Without a scene, drop the interactive group semantics and gesture hint.
    document.body.classList.remove('scene-ready');
    canvas.remove();
    for (const name of ['role','aria-label','aria-describedby']) stage.removeAttribute(name);
    if (label) label.hidden = true;
  }
})();
