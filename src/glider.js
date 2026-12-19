import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Bake the eleven exported finishes into one draw, preserving the original
 * face normals. The enamel and visor use an analytic sky reflection. */
async function paintedModel(url) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const positions = [],
    normals = [],
    finishes = [],
    index = [];
  const c = new THREE.Color();
  scene.updateMatrixWorld(true);
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    g.applyMatrix4(mesh.matrixWorld);
    const start = positions.length / 3;
    const mat = mesh.material;
    mat.color.getRGB(c, THREE.SRGBColorSpace);
    const kind = { Glass: 1, Tide: 2, Pearl: 3 }[mat.name] || 0;
    for (let i = 0; i < g.attributes.position.count; i++) {
      const t = i * 3;
      positions.push(
        g.attributes.position.array[t],
        g.attributes.position.array[t + 1],
        g.attributes.position.array[t + 2]
      );
      normals.push(
        g.attributes.normal.array[t],
        g.attributes.normal.array[t + 1],
        g.attributes.normal.array[t + 2]
      );
      finishes.push(c.r, c.g, c.b, kind);
    }
    for (const n of g.index.array) index.push(n + start);
    g.dispose();
    mat.dispose();
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('finish', new THREE.Float32BufferAttribute(finishes, 4));
  geo.setIndex(index);
  return geo;
}

export async function makeLark() {
  const geo = await paintedModel('./lark.glb');
  const shader = new THREE.ShaderMaterial({
    uniforms: {
      key: { value: new THREE.Vector3() },
      sky: { value: new THREE.Vector3() },
      flash: { value: 0 },
      surge: { value: 0 },
    },
    vertexShader: `
      attribute vec4 finish;
      varying vec4 vFinish;
      varying vec3 vNormal, vEye, vObject;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        vec3 n = normal;
        if(finish.w>.5 && finish.w<1.5) {
          vec3 curve = normalize((position-vec3(0.,.39,-.07))*vec3(1.,1.,.51));
          n = normalize(mix(n,curve,.67));
        }
        vNormal = normalMatrix*n;
        vEye = -mv.xyz;
        vFinish = finish;
        vObject = position;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec4 vFinish;
      varying vec3 vNormal, vEye, vObject;
      uniform vec3 key, sky;
      uniform float flash, surge;
      void main(){
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 refl = reflect(-eye,n);
        vec3 sun = normalize(vec3(.48,.82,-.51));
        float hard = max(0.,dot(n,sun));
        float fill = max(0.,dot(n,normalize(vec3(-.6,.48,.61))));
        float edge = 1.-max(0.,dot(n,eye));
        float gleam = pow(max(0.,dot(refl,sun)),27.);
        vec3 light = vec3(.405,.445,.55) + mix(vec3(1.),key,.34)*hard*.72 + fill*.28;
        vec3 outColor = vFinish.rgb * light + gleam*vec3(1.,.91,.73)*.51;
        outColor += pow(edge,3.)*mix(key,sky,.4)*(.16+.27*hard);
        outColor *= .83 + .17*smoothstep(-.36,.62,vObject.y);
        if(vFinish.w>.5) {
          if(vFinish.w<1.5) {
            float h = refl.y;
            vec3 cool = mix(vec3(.019,.087,.165),sky,smoothstep(-.14,1.,h)*.59);
            float stripe = smoothstep(.16,.27,h) - smoothstep(.27,.34,h);
            outColor = cool + (.13*stripe+gleam)*vec3(.69,.96,1.);
            outColor = mix(outColor,key,pow(edge,4.)*.52);
          } else {
            outColor = mix(vFinish.rgb,vec3(1.,.75,.22),surge*(vFinish.w>2.5?.22:.82));
          }
        }
        outColor = mix(outColor,vec3(.96,.99,1.),flash);
        gl_FragColor = vec4(outColor,1.);
      }`,
  });
  const obj = new THREE.Mesh(geo, shader);
  obj.frustumCulled = false;
  return obj;
}

/** The sector finish line and the larger-than-life dial behind the eclipse. */
export async function makeDial() {
  const geo = await paintedModel('./aureole.glb');
  const shader = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      phase: { value: 0 },
      fade: { value: 1 },
      blocked: { value: 0 },
      shore: { value: 0 },
    },
    vertexShader: `
      attribute vec4 finish;
      uniform float phase,fade,blocked,shore;
      varying vec4 vColor;
      void main(){
        vec3 n=normalize(normalMatrix*normal);
        vec3 paint=finish.rgb;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        float sun=max(0.,dot(n,normalize(vec3(.36,.78,.62))));
        float spec=pow(max(0.,dot(reflect(normalize(mv.xyz),n),
          normalize(vec3(-.32,.42,.71)))),16.);
        float glint=.5+.5*cos(phase+position.y*4.+position.x*5.);
        vec3 body=paint*(vec3(.47,.43,.48)+sun*.76)+vec3(1.,.84,.49)*spec*.58;
        if(finish.w>1.5){
          vec3 warmth=finish.w>2.5?vec3(1.,1.,.72):vec3(1.,.47,.10);
          body=mix(paint,warmth,blocked)*(.86+.26*glint);
        }
        float y=(modelMatrix*vec4(position,1.)).y;
        float mist=shore*smoothstep(0.,140.,-mv.z);
        vColor=vec4(mix(body,vec3(.96,.75,.59),mist*.42),
                    fade*mix(1.,smoothstep(.0,1.8,y),shore));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `varying vec4 vColor;
      void main(){ if(vColor.a<.025) discard; gl_FragColor=vColor; }`,
  });
  const dial = new THREE.Mesh(geo, shader);
  dial.renderOrder = 2;
  dial.frustumCulled = false;
  return dial;
}

// Use the same airframe so a recording can be recognized by silhouette. A
// moving scan band and the violet rim distinguish it from the actual pilot.
export function makeEcho(geometry) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { phase: { value: 0 }, opacity: { value: 0 } },
    vertexShader: `
      attribute vec4 finish;
      varying vec3 vNormal, vEye, vObject;
      varying float vFinish;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        vNormal=normalMatrix*normal;
        vEye=-mv.xyz;
        vObject=position;
        vFinish=finish.w;
      }`,
    fragmentShader: `
      uniform float phase, opacity;
      varying vec3 vNormal, vEye, vObject;
      varying float vFinish;
      void main(){
        vec3 n=normalize(vNormal);
        float fresnel=pow(1.-clamp(dot(n,normalize(vEye)),0.,1.),1.8);
        float scan=smoothstep(.72,.93,cos(vObject.z*11.-phase*4.4));
        float crown=step(.51,vFinish);
        vec3 hull=mix(vec3(.32,.23,.7),vec3(.69,.45,1.),max(n.y,0.));
        vec3 glow=mix(hull,vec3(.95,.90,1.),clamp(fresnel*.87+crown*.54+scan*.17,0.,1.));
        float alpha=opacity*(.55+.21*scan+fresnel*.32+crown*.27);
        gl_FragColor=vec4(glow,clamp(alpha,0.,.9));
      }`,
  });
  const craft = new THREE.Mesh(geometry, material);
  craft.frustumCulled = false;
  craft.visible = false;
  return craft;
}
