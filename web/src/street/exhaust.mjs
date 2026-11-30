import * as T from 'three';
// No billboard balls: two continuous nozzle-attached flames, with a pooled world-space spark trail.
export function exhaust(scene, chassis) {
  const uniforms = { time: { value: 0 }, power: { value: 0 } };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 st;varying float facing;uniform float time,power;void main(){
   st=uv;facing=abs(dot(normalize(normalMatrix*normal),normalize(-(modelViewMatrix*vec4(position,1.)).xyz)));vec3 p=position; float t=uv.y; float flick=.94+.06*sin(time*41.+t*31.);
   p.xz*=flick*(1.+.12*sin(22.*t-time*24.));p.x+=.03*t*t*sin(t*18.+time*16.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float time,power;varying vec2 st;varying float facing;void main(){
   float t=st.y; float ripple=.5+.5*cos(t*25.-time*19.);float lane=.5+.5*sin(st.x*37.7+sin(t*15.-time*8.));
   vec3 col=mix(vec3(.18,.26,1.),vec3(.02,.83,1.),1.-t);col=mix(col,vec3(.85,1.,1.),exp(-8.*t)+.28*ripple*(1.-t));
   float a=(1.-smoothstep(.1,1.,t))*(.45+.38*ripple+.17*lane)*power*smoothstep(0.,.62,facing)*.87;gl_FragColor=vec4(col,a);
   #include <colorspace_fragment>
 }`,
  });
  const group = new T.Group();
  chassis.add(group);
  // Lathe UV.y runs from the nozzle to the tip. Local +Y is subsequently rotated toward the tail.
  const shape = [
    new T.Vector2(0.106, 0),
    new T.Vector2(0.16, 0.14),
    new T.Vector2(0.13, 0.34),
    new T.Vector2(0.097, 0.65),
    new T.Vector2(0.016, 1),
  ];
  const geom = new T.LatheGeometry(shape, 16);
  const jets = [-0.66, 0.66].map((x) => {
    const m = new T.Mesh(geom, mat);
    m.position.set(x * 0.88, 0.34, -2.02);
    group.add(m);
    return m;
  });
  const count = 96,
    buf = new Float32Array(count * 6),
    color = new Float32Array(count * 6),
    geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(buf, 3).setUsage(T.DynamicDrawUsage),
    rgb = new T.BufferAttribute(color, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', rgb);
  const line = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  line.frustumCulled = false;
  scene.add(line);
  const pool = Array.from({ length: count }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    age: 1,
  }));
  let at = 0,
    credit = 0;
  return (p, g, dt, boost) => {
    const active = g.phase === 'running' && (g.jetY > 0.015 || boost),
      lift = g.jetY > 0.015;
    uniforms.time.value += dt;
    uniforms.power.value = T.MathUtils.damp(uniforms.power.value, active ? 1 : 0, 24, dt);
    group.visible = uniforms.power.value > 0.025;
    const slope = lift ? -0.54 : -0.06;
    for (const m of jets) {
      m.rotation.x = -Math.PI / 2 + slope;
      m.scale.set(1, uniforms.power.value * (lift ? 2.8 : 2.15), 1);
    }
    if (active) credit += dt * (lift ? 102 : 72);
    else credit = 0;
    while (credit >= 1) {
      credit--;
      const k = pool[at++ % count],
        j = jets[at % 2];
      j.updateWorldMatrix(true, false);
      k.p.set(0, 0.62 + Math.random() * 0.2, 0).applyMatrix4(j.matrixWorld);
      k.v.set(
        -p.dx * 17 + (Math.random() - 0.5) * 2.4,
        lift ? -9 - Math.random() * 3 : -0.8 + Math.random() * 1.4,
        -p.dz * 17 + (Math.random() - 0.5) * 2.4,
      );
      k.age = 0;
    }
    let live = 0;
    for (const k of pool) {
      if (k.age >= 0.32) continue;
      k.age += dt;
      k.p.addScaledVector(k.v, dt);
      const f = Math.max(0, 1 - k.age / 0.32),
        i = live++ * 2;
      pos.setXYZ(i, k.p.x, k.p.y, k.p.z);
      pos.setXYZ(i + 1, k.p.x - k.v.x * 0.035, k.p.y - k.v.y * 0.035, k.p.z - k.v.z * 0.035);
      rgb.setXYZ(i, 0.12 * f, 0.57 * f, f);
      rgb.setXYZ(i + 1, 0.008 * f, 0.06 * f, 0.18 * f);
    }
    geo.setDrawRange(0, live * 2);
    line.visible = live > 0;
    pos.needsUpdate = rgb.needsUpdate = true;
  };
}
