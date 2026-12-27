// Dreamspace spatial view v1. Copy this file into a static room and load it
// with a classic script tag. No imports, parent DOM access or shared origin.
(() => {
  const modes = new Set(["preview", "sleep", "enter", "play", "leave"]);
  const matrix = a => Array.isArray(a) && a.length === 16 && a.every(Number.isFinite);
  function valid(space) {
    if (space?.v !== 1 || !matrix(space.camera) || !matrix(space.projection)) return false;
    if (space.rejoin != null && !(Number.isFinite(space.rejoin) && space.rejoin >= 0 && space.rejoin <= 1)) return false;
    const p = space.player;
    return !p || [p.x, p.z, p.yaw, p.speed, p.cycle, p.time].every(Number.isFinite);
  }

  function validTiming(o) {
    const { characterHeight:h, durationMs:end, openMs, swingMs, rejoinMs, walkMs } = o;
    return [h,end,openMs,swingMs,rejoinMs,walkMs].every(Number.isFinite) &&
      h > 0 && h <= 1e4 && 0 < rejoinMs && rejoinMs <= openMs && swingMs > 0 &&
      openMs < walkMs && walkMs < end && openMs+swingMs < end && end <= 5000;
  }

  function connect(onView, { heap = false, onRelease, traveller = false, moves = false, onExit, onSharedExit, onPad } = {}) {
    const embedded = window !== parent && window.name === "dreamspace-portal";
    let mode = embedded ? "preview" : "play";
    let cancelModel, latest, exit, seq=0, pressed=false;
    const capabilities = { spatial:1, ...(onExit && {exitDoor:1}) };
    function tell(rift, data = {}, ports = []) {
      if (embedded) parent.postMessage({ rift, ...data }, "*", ports);
    }
    function reply(op, fields = {}) {
      if (exit) tell("exitDoor",{v:1,id:exit.id,op,...fields});
    }
    // O opens a portal to another world (hub spec 12). The hub can't hear keys inside this page, so pass it on.
    // It never says where the portal leads. Leave the key alone in the room itself.
    function portalKey(event) {
      const down = event.type === "keydown";
      if (event.code !== "KeyO" || (down ? event.repeat || mode !== "play" || event.ctrlKey || event.metaKey || event.altKey ||
          event.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName) : !pressed)) return;
      pressed = down;
      tell("portal",{version:1,op:"key",down,shift:event.shiftKey});
    }
    async function offer(o) {
      if (!onExit || exit || mode !== "play" || o.v !== 1 || o.op !== "offer" ||
          typeof o.id !== "string" || o.id.length>64 || !validTiming(o) ||
          o.style !== "walnut" || o.height !== 1.25*o.characterHeight || o.width !== o.height*3/7) return;
      exit = o;
      let answer;
      try { answer = await onExit(o); } catch { /* Decline and let the host finish. */ }
      if (exit !== o) return;
      if (answer?.op === "accept") {
        const {door,player,camera,projection} = answer;
        reply("accept",{door,player,camera,projection});
      } else reply(answer?.op === "own" ? "own" : "decline");
    }
    function receive(event) {
      if (event.source !== parent) return;
      const data = event.data;
      if (data?.rift === "exitDoor") return offer(data);
      if (data?.rift === "shared" && mode === "play" && !exit && data.data?.exitDoor === 1)
        return onSharedExit?.(data.from,data.data);
      // The phone controller (platform spec PAD-6): both sticks, right and up positive, and the buttons held.
      if (data?.rift === "pad" && data.version === 1) {
        if (data.op === "status" || data.op === "input" && mode === "play") onPad?.(data);
        return;
      }
      if (data?.rift === "release" && mode === "play" && data.action === "touchForward") {
        onRelease?.(data.action);
        return;
      }
      if (heap && data?.rift === "readHeap" && mode === "preview") {
        try {
          const bytes = performance.memory?.usedJSHeapSize;
          if (Number.isFinite(bytes) && bytes > 0) tell("heap", { bytes });
        } catch { /* A sandbox may deny access to memory measurements. */ }
        return;
      }
      if (data?.rift !== "view" || !modes.has(data.mode)) return;
      if (data.space != null && !valid(data.space)) return;
      const sample = data.exitDoor;
      if (sample && (!exit || data.mode !== "leave" || !data.space?.player || sample.v !== 1 ||
          sample.id !== exit.id || !Number.isSafeInteger(sample.seq) || sample.seq <= seq ||
          !Number.isFinite(sample.elapsedMs) || sample.elapsedMs<0 || sample.elapsedMs>exit.durationMs)) return;
      if (sample) seq = sample.seq;
      mode = data.mode;
      const amount = Number.isFinite(data.amount) ? Math.min(1, Math.max(0, data.amount)) : 0;
      latest = { mode, amount, space: data.space, movement: data.movement };
      // Back from a nap while a portal was open on a phone. Carry on from where the player stood.
      if (mode === "play" && data.resume === true) latest.resume = true;
      if (Number.isFinite(data.characterHeight)) latest.characterHeight = data.characterHeight;
      if (sample) latest.exitDoor = sample;
      onView(latest);
    }
    let model = null, doorModel = null, movesModel = null, character = null;
    if (embedded) {
      window.addEventListener("message", receive);
      if ((traveller || onExit) && typeof MessageChannel === "function") {
        // Only the parent has this reply port. Older hosts ignore it.
        const {port1,port2} = new MessageChannel();
        const validModel = (blob, limit) => blob instanceof Blob && blob.type === "model/gltf-binary" &&
          blob.size >= 28 && blob.size <= limit*1024*1024 ? blob : null;
        const models = new Promise(resolve => {
          let pending = false;
          const finish = value => {
            clearTimeout(timeout);
            port1.close();
            cancelModel = null;
            resolve(value);
          };
          cancelModel = () => finish(null);
          let timeout = setTimeout(cancelModel, 900);
          port1.onmessageerror = cancelModel;
          port1.onmessage = ({data}) => {
            if (data?.rift !== "traveller" || data.v !== 1) return finish(null);
            if (data.pending === true && !pending) {
              pending = true;
              clearTimeout(timeout);
              timeout = setTimeout(cancelModel, 10000);
              return;
            }
            finish(data);
          };
        });
        if (traveller) model = models.then(m=>validModel(m?.model,5));
        // Older hubs know neither. Then there are no moves, and the character has no name.
        if (traveller && moves) movesModel = models.then(m=>validModel(m?.moves,1));
        if (traveller) character = models.then(m=>typeof m?.character==="string" ? m.character.slice(0,40) : null);
        if (onExit) doorModel = models.then(m=>validModel(m?.exitDoor,1.5));
        tell("loading", { ...capabilities, ...(traveller && {traveller:1}), ...(traveller && moves && {moves:1}) }, [port2]);
      } else tell("loading",capabilities);
      if (onPad) tell("pad",{version:1,op:"listen"});
      tell("portal",{version:1,op:"listen"});
      window.addEventListener("keydown",portalKey,true);
      window.addEventListener("keyup",portalKey,true);
    }
    return {
      embedded, model, doorModel, moves:movesModel, character,
      // Acknowledge only frames the renderer actually presented.
      frame: (number = ++seq) => reply("frame",{seq:number}),
      done: () => reply("done"),
      get latest() { return latest; },
      ready: () => tell("ready", { ...capabilities, heap }),
      leave: () => tell("leave"),
      error: message => tell("error", { message: String(message) }),
      dispose() {
        exit = null;
        cancelModel?.();
        window.removeEventListener("message", receive);
        window.removeEventListener("keydown",portalKey,true);
        window.removeEventListener("keyup",portalKey,true);
      },
    };
  }

  // entrance is a rigid matrix from door metres (+X right, +Y up, -Z inward)
  // to room world coordinates. The camera must be unparented or at scene root.
  function three(THREE, entrance = new THREE.Matrix4()) {
    const pose = new THREE.Matrix4();
    return (camera, space) => {
      pose.fromArray(space.camera).premultiply(entrance);
      pose.decompose(camera.position, camera.quaternion, camera.scale);
      camera.projectionMatrix.fromArray(space.projection);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
      // Match Three's perspective fields so a later resize or control update
      // can rebuild a symmetric lens without resetting to the room's default.
      const p = space.projection;
      camera.fov = 360 / Math.PI * Math.atan(1 / p[5]);
      camera.aspect = p[5] / p[0];
      camera.near = p[14] / (p[10] - 1);
      camera.far = p[14] / (p[10] + 1);
      return space.player;
    };
  }
  // The built-in traveller profile contains one GLB with inline images.
  // Reject external references before the GLTFLoader gets any opportunity
  // to resolve them. No scripts, shader source or URLs come from the host.
  function inspect(bytes, kind = "traveller") {
    const door = kind==="door", clips = kind==="moves", most = clips ? 1024 : 256;
    const bad = () => { throw Error("Unsupported traveller data"); };
    const header = new DataView(bytes);
    const n = header.getUint32(12,true);
    if (header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2 ||
        header.getUint32(8,true)!==bytes.byteLength || header.getUint32(16,true)!==0x4e4f534a ||
        n>256*1024 || n%4 || 28+n>bytes.byteLength ||
        header.getUint32(n+20,true)!==bytes.byteLength-n-28 || header.getUint32(n+24,true)!==0x004e4942) bad();
    const text = new TextDecoder().decode(new Uint8Array(bytes,20,n));
    const allowed = new Set(["EXT_texture_webp","KHR_materials_sheen","KHR_materials_emissive_strength"]);
    const gltf = JSON.parse(text,(key,value)=>{
      if (["uri","__proto__","prototype","constructor","sparse","targets"].includes(key)) bad();
      if (key==="extensions" && Object.keys(value).some(name=>!allowed.has(name))) bad();
      return value;
    });
    const size = bytes.byteLength-n-28;
    const list = (a,max) => Array.isArray(a) && a.length && a.length<=max;
    const {buffers,bufferViews,accessors,images,nodes,meshes,animations} = gltf;
    if (door) {
      if (gltf.extras?.exitDoor!==1 || gltf.extras.style!=="walnut" || gltf.extras.height!==2.1 ||
          gltf.extras.width!==.9 || animations || gltf.skins || !list(images,2)) bad();
    } else if (clips) {
      // Joints and animations only: nothing to draw, nothing to fetch.
      const {travellerMoves,moves,paces} = gltf.extras || {};
      const named = a => list(a,64) && a.every(m=>typeof m?.id==="string" && animations.some(c=>c.name===m.id));
      if (travellerMoves!==1 || !list(animations,128) || !named(moves) || !named(paces) || meshes || images ||
          gltf.materials || gltf.textures || gltf.skins ||
          paces.some((p,i)=>!(p.speed>(paces[i-1]?.speed ?? 0) && p.stride>0 && p.speed<=20))) bad();
    } else if (gltf.extras?.traveller!==1 || !["high","mobile","lite"].includes(gltf.extras.detail) ||
        !list(animations,3) || animations.length!==3) bad();
    if (gltf.asset?.version!=="2.0" ||
        !list(buffers,1) || buffers[0].byteLength!==size || !list(bufferViews,most) ||
        !list(accessors,most) || !list(nodes,128) || !clips && (!list(meshes,32) ||
        meshes.some(m=>!list(m.primitives,8)) ||
        !list(images,3) || images.some(i=>!(i.mimeType==="image/webp" || door && i.mimeType==="image/png") ||
          !Number.isInteger(i.bufferView) || !bufferViews[i.bufferView]))) bad();
    // The profile uses tightly packed, embedded attributes. Bound the ranges
    // before a loader allocates geometry from a malformed count or stride.
    for (const {buffer,byteOffset=0,byteLength,byteStride} of bufferViews) {
      if (buffer!==0 || byteStride!=null || !Number.isInteger(byteOffset) || byteOffset<0 ||
          !Number.isInteger(byteLength) || byteLength<1 || byteOffset+byteLength>size) bad();
    }
    for (const {bufferView,componentType,type,count,byteOffset=0} of accessors) {
      const width = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type] * ({5122:2,5123:2,5125:4,5126:4}[componentType]);
      if (!width || !Number.isInteger(bufferView) || !bufferViews[bufferView] ||
          !Number.isInteger(count) || count<1 || count>300000 || !Number.isInteger(byteOffset) ||
          byteOffset<0 || byteOffset+count*width>bufferViews[bufferView].byteLength) bad();
    }
    return clips ? gltf.extras : gltf.extras.detail;
  }

  // Optional painted side view. Standard glTF renderers still have the base UVs.
  async function paint(THREE, gltf, mesh) {
    const mat = mesh.material;
    const {sideMap,tint} = mat.userData;
    if (!mesh.geometry.attributes._alternate || !mat.map) return;
    if (Array.isArray(tint) && tint.length===3 && tint.every(Number.isFinite)) mat.color.fromArray(tint);
    const side = sideMap===2 ? await gltf.parser.getDependency("texture",2) : mat.map;
    if (!side?.isTexture) throw Error("Missing traveller painting");
    side.colorSpace = THREE.SRGBColorSpace;
    side.anisotropy = mat.map.anisotropy = 4;
    mat.onBeforeCompile = shader => {
      shader.uniforms.riftProfile = {value:side};
      shader.vertexShader = "attribute vec3 _alternate; varying vec3 vSide;\n" +
        shader.vertexShader.replace("#include <uv_vertex>","#include <uv_vertex>\n vSide = _alternate;");
      shader.fragmentShader = "varying vec3 vSide; uniform sampler2D riftProfile;\n" +
        shader.fragmentShader.replace("#include <map_fragment>",
          "diffuseColor *= mix(texture2D(map,vMapUv),texture2D(riftProfile,vSide.xy),vSide.z);");
    };
    return side;
  }

  // The hub's own paces and moves on the hub's own traveller, blended as the hub does it, so
  // both halves of him agree in the doorway. Null when the room didn't ask or the hub is older.
  async function performer(THREE, GLTFLoader, link, mixer) {
    const blob = await link.moves;
    if (!blob) return null;
    try {
      const bytes = await blob.arrayBuffer(), {moves,paces} = inspect(bytes,"moves");
      const {animations} = await new GLTFLoader().parseAsync(bytes,"");
      const action = id => {
        const a = mixer.clipAction(animations.find(c=>c.name===id)).play();
        a.setEffectiveWeight(0);
        return a;
      };
      const steps = paces.map(p=>({...p,action:action(p.id)})), acts = new Map();
      const {smoothstep:smooth,clamp} = THREE.MathUtils, now = {share:0,rate:0,a:0,t:0};
      let current = null;
      return {
        moves,
        start(id) {
          const move = moves.find(m=>m.id===id);
          if (!move) return false;
          for (const m of acts.values()) m.stopping = true;
          let m = acts.get(id);
          if (!m) acts.set(id,m={...move,action:action(id),amount:0});
          current = Object.assign(m,{time:0,stopping:false});
          return true;
        },
        stop() { if (current) current.stopping = true; },
        // Between two paces at the same point of the step. People change from a walk to a jog
        // within a step or two, at about 2.3 m/s, so that one is a short blend.
        pace(speed) {
          let a = 0;
          while (a<steps.length-2 && speed>steps[a+1].speed) a++;
          const low = steps[a], high = steps[a+1];
          now.a = a;
          now.t = high.id==="jog" ? smooth(speed,1.9,2.7) : clamp((speed-low.speed)/(high.speed-low.speed),0,1);
          now.share = smooth(speed,0,.5);
          now.rate = speed>0 ? speed/(Math.max(.2,now.share)*(low.stride+(high.stride-low.stride)*now.t)) : 0;
          return now;
        },
        pose(dt,cycle,speed) {
          let left = 1;
          for (const m of acts.values()) {
            m.time += dt;
            if (m.loop) m.time %= m.seconds;
            if (!m.loop && m.time>=m.seconds || speed>.25) m.stopping = true;
            m.amount = clamp(m.amount+(m.stopping ? -dt/.22 : dt/.18),0,1);
            m.action.time = Math.min(m.time,m.seconds);
          }
          // The latest move is on top. What it leaves goes to the ones that are fading out.
          for (const m of [current,...[...acts.values()].filter(m=>m!==current)]) {
            if (!m) continue;
            m.action.setEffectiveWeight(left*m.amount);
            left *= 1-m.amount;
          }
          steps.forEach((step,i)=>{
            const w = i===now.a ? 1-now.t : i===now.a+1 ? now.t : 0;
            step.action.time = cycle*step.stride/step.speed;
            step.action.setEffectiveWeight(left*now.share*w);
          });
          return left;
        },
      };
    } catch (error) {
      console.warn("Without the hub's moves.",error.message);
      return null;
    }
  }

  // Optional Three.js convenience. The room owns positioning and movement.
  // Local playback uses the same phase at the door and on the first play frame.
  async function traveller(THREE, GLTFLoader, link) {
    const blob = await link.model;
    if (!blob) return null;
    let root, mixer;
    const textures = new Set();
    let disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      mixer?.stopAllAction();
      if (mixer) mixer.uncacheRoot(root);
      root?.removeFromParent();
      root?.traverse(o=>{
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.skeleton?.dispose();
        o.material.dispose();
      });
      for (const t of textures) { t.dispose(); t.image?.close?.(); }
      textures.clear();
    }
    try {
      const bytes = await blob.arrayBuffer();
      const detail = inspect(bytes);
      const manager = new THREE.LoadingManager();
      manager.setURLModifier(url=>{
        if (!url.startsWith("blob:")) throw Error("Traveller images must be embedded");
        return url;
      });
      const gltf = await new GLTFLoader(manager).parseAsync(bytes,"");
      root = gltf.scene;
      const gun = root.getObjectByName("Lantern"), skin = [];
      root.traverse(o=>{
        if (!o.isMesh) return;
        for (const map of ["map","normalMap","roughnessMap","metalnessMap","aoMap"]) {
          if (o.material[map]) textures.add(o.material[map]);
        }
        if (o.isSkinnedMesh) skin.push(o);
        if (o.material.transparent) o.material.depthWrite=false;
      });
      if (!gun || !skin.length || skin.some(m=>!m.material.map?.image)) throw Error("Incomplete traveller");
      for (const mesh of skin) {
        mesh.frustumCulled=false;
        const side = await paint(THREE,gltf,mesh);
        if (side) textures.add(side);
      }
      mixer = new THREE.AnimationMixer(root);
      const actions = ["Idle","Walk","Run"].map(name=>{
        const clip = gltf.animations.find(c=>c.name===name);
        if (!clip || !Number.isFinite(clip.duration) || clip.duration<=0) throw Error("Missing traveller motion");
        return mixer.clipAction(clip).play();
      });
      const [idle,walk,run] = actions.map(a=>a.getClip().duration);
      const smooth = THREE.MathUtils.smoothstep;
      const extra = await performer(THREE,GLTFLoader,link,mixer);
      let cycle=0, time=0;
      return {
        root, detail, rig:{gun}, dispose,
        character:await link.character ?? null,
        // The moves this hub sent, or none. `perform` answers whether it has that one.
        moves:extra?.moves ?? [],
        perform(id) { return extra?.start(id) ?? false; },
        rest() { extra?.stop(); },
        get motion() { return {cycle,time}; },
        update(dt,speed,_aim,phase,clock) {
          time = clock ?? time+dt;
          if (extra) {
            const {share,rate} = extra.pace(speed);
            cycle = phase ?? (cycle+dt*rate)%1;
            const left = extra.pose(dt,cycle,speed);
            actions[0].time = time%idle;
            actions[0].setEffectiveWeight(left*(1-share));
            actions[1].setEffectiveWeight(0);
            actions[2].setEffectiveWeight(0);
            mixer.update(0);
            return;
          }
          const moving = smooth(speed,0,2.85), fast = smooth(speed,3,6.35);
          const rate = ((1-fast)/walk + fast/run) * Math.min(1,speed/1.6);
          cycle = phase ?? (cycle+dt*rate)%1;
          actions[0].time = time%idle;
          actions[1].time = cycle*walk;
          actions[2].time = cycle*run;
          actions[0].setEffectiveWeight(1-moving);
          actions[1].setEffectiveWeight(moving*(1-fast));
          actions[2].setEffectiveWeight(moving*fast);
          mixer.update(0);
        },
      };
    } catch (error) {
      dispose();
      console.warn("Using the room's local traveller.",error.message);
      return null;
    }
  }

  // Map host metres into the room's second doorway. Rotate and translate
  // exactly as in spatial v1. Scale lengths, never the camera's unit axes.
  function atExit(T, entrance, door, height) {
    const scale = height/1.75;
    const basis = new T.Matrix4().makeRotationY(door.yaw).setPosition(door.x,door.y,door.z);
    const room = entrance.clone().multiply(basis);
    const apply = three(T,room);
    return {
      plane:new T.Plane(new T.Vector3(0,0,-1),0).applyMatrix4(room),
      track(camera,space) {
        const eye = space.camera.slice(), projection = space.projection.slice();
        for (const i of [12,13,14]) eye[i]*=scale;
        projection[14]*=scale;
        const p = apply(camera,{...space,camera:eye,projection});
        const feet = new T.Vector3(p.x,0,p.z).multiplyScalar(scale).applyMatrix4(basis);
        return {...p,x:feet.x,y:feet.y,z:feet.z,yaw:p.yaw+door.yaw};
      },
    };
  }

  // Exit Door v1. A small, unskinned GLB is shared by the local opening
  // and any peer doors. Only the departing player cuts through to the hub.
  async function exitDoor(T, GLTFLoader, link) {
    const blob = await link.doorModel;
    if (!blob || blob.size > 1.5*1024*1024) return null;
    let template;
    try {
      const bytes = await blob.arrayBuffer();
      inspect(bytes,"door");
      const manager = new T.LoadingManager();
      manager.setURLModifier(url=>{
        if (!url.startsWith("blob:")) throw Error("Expected embedded door art");
        return url;
      });
      template = (await new GLTFLoader(manager).parseAsync(bytes,"")).scene;
      for (const name of ["Hinge","Lever","Leaf","Star"]) {
        if (!template.getObjectByName(name)) throw Error("Missing door fitting");
      }
    } catch { return null; }

    const smooth = T.MathUtils.smoothstep;
    function place(stage,door,offer,peer = false) {
      const root = template.clone();
      const {height,openMs,swingMs} = offer;
      root.position.set(door.x,door.y,door.z);
      root.rotation.y = door.yaw + Math.PI;
      root.scale.setScalar(height/2.1);
      const hinge = root.getObjectByName("Hinge"), lever = root.getObjectByName("Lever");
      const grip = new T.Object3D();
      grip.position.set(.085,.024,.007);
      lever.add(grip);
      const materials = new Set(), reveal = new T.Plane();
      const down = new T.Vector3(0,-1,0);
      root.traverse(o=>{
        if (!o.isMesh) return;
        const m = o.material = o.material.clone();
        materials.add(m);
        m.clippingPlanes = [reveal];
        if (m.userData.tint?.length === 3) m.color.fromArray(m.userData.tint);
        if (m.map) m.map.anisotropy = 4;
        // Keep warm highlights in rooms without an environment map.
        if (m.metalness > .5) {
          m.emissive.setRGB(.39,.155,.036);
          m.metalness = .5;
        }
      });
      hinge.traverse(o=>{
        if (!o.isMesh) return;
        o.material.transparent = true;
        o.material.blending = T.NoBlending;
        o.renderOrder = 12;
      });
      const hole = new T.Mesh(new T.PlaneGeometry(.901,2.101),new T.MeshBasicMaterial({
        transparent:true, blending:T.NoBlending, depthWrite:false, side:T.DoubleSide,
        opacity:peer ? 1 : 0, color:peer ? 0xffedbd : 0, toneMapped:false,
      }));
      hole.material.forceSinglePass = true;
      hole.position.y = 1.05;
      hole.renderOrder = 11;
      root.add(hole);
      // A luminous line rises along the jambs before the lever turns.
      const edge = new T.Mesh(new T.PlaneGeometry(1.61,2.65),new T.ShaderMaterial({
        uniforms:{rise:{value:0}, light:{value:0}},
        blending:T.AdditiveBlending, transparent:true, depthWrite:false,
        vertexShader:`
          varying vec2 xy;
          void main(){
            xy = position.xy + vec2(0.,1.1);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec2 xy;
          uniform float rise, light;
          void main(){
            float rect = max(abs(xy.x)-.552, abs(xy.y-1.1)-1.11);
            float d = abs(rect);
            float tip = exp(-abs(xy.y-rise)*12.);
            float trail = 1.-smoothstep(rise-.03,rise+.06,xy.y);
            float rim = exp(-65.*d)+.17*exp(-14.*d);
            float line = exp(-abs(rect+.1)*85.);
            float a = rim*(tip*2.+.45*trail)+light*(line+.2*exp(-abs(rect+.1)*11.));
            gl_FragColor = vec4(1.,.69,.3,min(1.,a));
          }`,
      }));
      edge.position.set(0,1.1,.122);
      edge.renderOrder = 13;
      root.add(edge);
      // Ground the threshold with a short contact shadow. Light from the
      // far room spreads across the floor as the free edge moves away.
      const pool = new T.Mesh(new T.PlaneGeometry(2.42,2.8),new T.ShaderMaterial({
        uniforms:{turn:{value:0}, alpha:{value:0}},
        transparent:true, depthWrite:false,
        vertexShader:`
          varying vec2 p;
          void main(){
            p = vec2(position.x, .99-position.y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec2 p;
          uniform float turn, alpha;
          void main(){
            float base = length(vec2(max(0.,abs(p.x)-.49),p.y));
            float shade = .51*exp(-base*7.);
            float side = abs(p.x+.08*p.y);
            float beam = 1.-smoothstep(.38+.13*p.y,.48+.34*p.y,side);
            float soft = smoothstep(-.06,.08,p.y) * (1.-smoothstep(.02,2.34,p.y));
            float sun = turn*beam*soft;
            gl_FragColor = vec4(mix(vec3(.04,.02,.01),vec3(1.,.78,.46),min(1.,sun*3.)),
              alpha*max(shade,.51*sun));
          }`,
      }));
      pool.rotation.x = -Math.PI/2;
      pool.position.set(0,.006,.99);
      pool.renderOrder = 2;
      root.add(pool);
      stage.add(root);
      stage.updateWorldMatrix(true,false);
      function update(ms, closing=0, vanish=0) {
        const turn = smooth(ms,openMs,openMs+swingMs)*(1-closing);
        const press = smooth(ms,openMs-155,openMs) * (1-smooth(turn,.12,.51));
        const rise = 2.54 * smooth(ms,0,Math.min(510,openMs*.65))*(1-vanish) - .05;
        pool.material.uniforms.turn.value = turn;
        pool.material.uniforms.alpha.value = smooth(rise,0,.5);
        edge.visible = rise>0;
        reveal.set(down,door.y+rise*root.scale.y).applyMatrix4(stage.matrixWorld);
        hinge.rotation.y = -Math.PI*.5*turn;
        lever.rotation.z = -.42*press;
        hole.visible = turn > 0;
        edge.material.uniforms.rise.value = rise;
        edge.material.uniforms.light.value = .18+.83*Math.sin(turn*Math.PI);
        return smooth(ms,openMs-340,openMs-135)*(1-smooth(turn,.13,.51));
      }
      update(0);
      return {root, grip, update, dispose(){
        root.removeFromParent();
        for (const m of materials) m.dispose();
        for (const o of [hole,edge,pool]) { o.geometry.dispose(); o.material.dispose(); }
      }};
    }
    return {place,dispose(){
      const paints = new Set();
      template.traverse(o=>{
        if (!o.isMesh) return;
        if (o.material.map) paints.add(o.material.map);
        o.geometry.dispose(); o.material.dispose();
      });
      for (const t of paints) { t.dispose(); t.image?.close?.(); }
    }};
  }

  // Two-link left arm, only on a supplied rig. The right hand keeps its
  // lantern. Save the animated pose so application never accumulates.
  function reach(T, actor) {
    const bones = ["Chest","Head","LeftUpperArm","LeftLowerArm","LeftHand"].map(n=>actor.root.getObjectByName(n));
    if (bones.some(b=>!b)) return ()=>{};
    const [chest,head,arm,elbow,hand] = bones;
    let saved;
    return (grip,weight)=>{
      if (saved) {
        bones.forEach((b,i)=>b.quaternion.copy(saved[i]));
        saved = null;
      }
      if (!(weight>0)) return;
      saved = bones.map(b=>b.quaternion.clone());
      chest.rotation.x += .29*weight;
      chest.rotation.y -= .32*weight;
      head.rotation.x += .19*weight;
      head.rotation.y += .30*weight;
      const axis = chest.worldToLocal(grip.getWorldPosition(new T.Vector3())).sub(arm.position);
      const wrist = new T.Quaternion().setFromEuler(new T.Euler(-.14,-1.23,0));
      const lower = new T.Vector3(0,-.093,-.006).applyQuaternion(wrist).add(hand.position);
      const a = elbow.position.length(), b = lower.length();
      const d = T.MathUtils.clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001);
      const along = (d*d+a*a-b*b)/(2*d);
      axis.normalize();
      const bend = new T.Vector3(.72,-.82,-.56);
      bend.addScaledVector(axis,-axis.dot(bend)).normalize();
      const upper = bend.multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along);
      const forearm = axis.multiplyScalar(d).sub(upper);
      const turn = new T.Quaternion().setFromUnitVectors(elbow.position.clone().normalize(),upper.normalize());
      arm.quaternion.slerp(turn,weight);
      forearm.applyQuaternion(turn.invert());
      elbow.quaternion.slerp(turn.setFromUnitVectors(lower.normalize(),forearm.normalize()),weight);
      hand.quaternion.slerp(wrist,weight);
    };
  }

  // Optional observers for rooms without their own remote actor renderer.
  // One bounded cue per sender. The viewer uses their local models and a
  // solid light opening, never a transparent cut or a change to their view.
  function observers(T, GLTFLoader, link, doors, stage, draw) {
    const peers = new Map(), smooth = T.MathUtils.smoothstep;
    async function start(sender, cue) {
      const from = sender?.id;
      if (!doors || !link.model || peers.size >= 3 || peers.has(from) ||
          !(typeof from === "string" && from.length>0 && from.length<=128 || Number.isSafeInteger(from)) ||
          cue?.exitDoor!==1 || cue.op!=="start" || !validTiming(cue)) return;
      const {door:d,player:p,characterHeight:h} = cue;
      const pose = o => o && [o.x,o.y,o.z,o.yaw].every(n=>Number.isFinite(n) && Math.abs(n)<=1e5);
      if (!pose(d) || !pose(p) || Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z)>2.1*h ||
          !Number.isFinite(p.cycle) || !Number.isFinite(p.time)) return;
      const pending = {};
      peers.set(from,pending);
      const actor = await traveller(T,GLTFLoader,link);
      if (peers.get(from)!==pending) { actor?.dispose(); return; }
      if (!actor) { peers.delete(from); return; }
      const door = doors.place(stage,d,{...cue,height:1.25*h},true);
      const root = actor.root, size = h/1.75, hand = reach(T,actor);
      const normal = new T.Vector3(Math.sin(d.yaw),0,Math.cos(d.yaw));
      const plane = atExit(T,stage.matrixWorld,d,h).plane;
      root.traverse(o=>{ if (o.isMesh) o.material.clippingPlanes = [plane]; });
      stage.add(root);
      root.scale.setScalar(size);
      const feet = new T.Vector3(p.x,p.y,p.z), start = performance.now();
      const yaw = Math.atan2(Math.sin(p.yaw-d.yaw),Math.cos(p.yaw-d.yaw));
      let last = 0;
      peers.set(from,{
        dispose(){ door.dispose(); actor.dispose(); },
        update(now){
          const ms = Math.max(0,now-start), dt = Math.min(.1,(ms-last)/1000);
          const join = smooth(ms,0,cue.rejoinMs);
          const walking = smooth(ms,cue.walkMs,cue.walkMs+400);
          const distance = -.36 + Math.max(0,ms-cue.walkMs)*.00255*walking;
          const close = smooth(ms,cue.durationMs-cue.swingMs-190,cue.durationMs-190);
          const weight = door.update(ms,close,smooth(ms,cue.durationMs-185,cue.durationMs));
          root.position.set(d.x,d.y,d.z).addScaledVector(normal,size*distance).lerp(feet,1-join);
          root.rotation.y = d.yaw + yaw*(1-join);
          root.visible = distance < .65;
          hand();
          actor.update(dt,walking*2.55+Math.sin(join*Math.PI)*2.2,0,last ? undefined : p.cycle,p.time+ms/1000);
          hand(door.grip,weight);
          last = ms;
          return ms>=cue.durationMs;
        },
      });
      draw();
    }
    return { start, update(now) {
      for (const [id,peer] of peers) {
        if (!peer.update) continue;
        if (peer.update(now)) { peer.dispose(); peers.delete(id); }
        draw();
      }
    }, dispose(){
      for (const peer of peers.values()) peer.dispose?.();
      peers.clear();
    }};
  }

  window.RiftView = Object.freeze({ connect, three, traveller, exitDoor, atExit, reach, observers });
})();
