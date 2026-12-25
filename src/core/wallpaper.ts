// Fondo de pantalla: el Misti, sus vecinos y una ciudad de bloques de sillar.
// Todo usa los colores del escritorio activo, así que el paisaje cambia de hora con cada proyecto.
import {
  BoxGeometry, BufferGeometry, Color, DoubleSide, InstancedMesh, MathUtils, Matrix4, Mesh, PerspectiveCamera,
  PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector3, type WebGLRenderer,
} from 'three'
import type { Scheme } from '../data/content'

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  const top = hash(xi, yi) * (1 - a) + hash(xi + 1, yi) * a
  const low = hash(xi, yi + 1) * (1 - a) + hash(xi + 1, yi + 1) * a
  return top * (1 - b) + low * b
}
const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17

/** Cono con quebradas que bajan desde el cráter. */
function cone(x: number, z: number, cx: number, cz: number, height: number, radius: number, rough: number): number {
  const dx = x - cx, dz = z - cz
  const d = Math.hypot(dx, dz) / radius
  if (d > 1.6) return 0
  const angle = Math.atan2(dz, dx)
  const gully = Math.abs(noise(angle * 5 + 20, d * 2.2) - 0.5) * 2
  const slope = Math.pow(Math.max(0, 1 - d / 1.6), 2.1)
  const crater = d < 0.055 ? (0.055 - d) * 1.6 : 0
  return height * (slope - crater) * (1 - gully * rough * Math.min(1, d * 3)) 
}
function elevation(x: number, z: number): number {
  const misti = cone(x, z, 0, -40, 37, 47, 0.24)
  const chachani = Math.max(cone(x, z, -88, -62, 40, 40, 0.5), cone(x, z, -66, -70, 34, 34, 0.55), cone(x, z, -112, -54, 30, 36, 0.5))
  const pichu = Math.max(cone(x, z, 82, -66, 27, 40, 0.6), cone(x, z, 108, -58, 24, 36, 0.6))
  const far = Math.min(1, Math.max(0, (-z - 2) / 30))
  return Math.max(misti, chachani, pichu) + fbm(x * 0.09, z * 0.09) * (0.4 + far * 3.4)
}

const shared = /* glsl */ `
  uniform vec3 uLight, uShade, uRockL, uRockS, uHaze, uAccent; uniform float uNight;
  float bayer(vec2 p){ vec2 a=floor(mod(p,4.)); float x=a.x,y=a.y;
    float m=mod(x+y,2.)*2.+mod(y,2.); vec2 b=floor(a/2.); return (m*4.+mod(b.x+b.y,2.)*2.+mod(b.y,2.))/16.; }
`

export class Wallpaper {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 0.5, 600)
  private uniforms = {
    uTop: { value: new Color() }, uBottom: { value: new Color() },
    uLight: { value: new Color() }, uShade: { value: new Color() }, uHaze: { value: new Color() },
    uRockL: { value: new Color() }, uRockS: { value: new Color() }, uAccent: { value: new Color() }, uNight: { value: 0 }, uPixel: { value: 3 }, uSun: { value: new Vector3() },
  }
  private look = new Vector3()

  constructor(quality: 'high' | 'low') {
    const seg = quality === 'high' ? 190 : 110
    const sky = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vP; void main(){ vP = uv; gl_Position = vec4(position.xy, 1., 1.); }',
        fragmentShader: /* glsl */ `varying vec2 vP; uniform vec3 uTop,uBottom; uniform float uPixel; ${shared}
          void main(){
            float t = clamp((vP.y - .3) / .7, 0., 1.);
            float steps = 9.; float d = bayer(gl_FragCoord.xy / uPixel);
            t = floor(t * steps + d) / steps;
            vec3 c = mix(uBottom, uTop, t);
            // Pocas estrellas, solo de noche y en la parte alta.
            vec2 cell = floor(gl_FragCoord.xy / (uPixel * 1.5));
            float star = step(.9988, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453)) * smoothstep(.55, .95, vP.y);
            gl_FragColor = vec4(mix(c, uLight, star * uNight * .75), 1.);
            #include <colorspace_fragment>
          }`,
      }),
    )
    sky.frustumCulled = false
    sky.renderOrder = -10

    const ground = new PlaneGeometry(300, 150, seg, Math.round(seg * 0.62)) as BufferGeometry
    ground.rotateX(-Math.PI / 2).translate(0, 0, -38)
    const pos = ground.attributes.position!
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (hash(i, 3) - 0.5) * 0.7, z = pos.getZ(i) + (hash(i, 7) - 0.5) * 0.7
      pos.setXYZ(i, x, elevation(x, z), z)
    }
    const faceted = ground.toNonIndexed()
    faceted.computeVertexNormals()
    ground.dispose()

    const rock = (instanced: boolean) => new ShaderMaterial({
      uniforms: this.uniforms, side: DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vN, vW; varying float vSeed;
        void main(){
          #ifdef USE_INSTANCING
            vec4 w = instanceMatrix * vec4(position, 1.); vN = normal; vSeed = fract(instanceMatrix[3].x * 7.13 + instanceMatrix[3].z * 3.7);
          #else
            vec4 w = vec4(position, 1.); vN = normal; vSeed = 0.;
          #endif
          vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `varying vec3 vN, vW; varying float vSeed; ${shared} uniform vec3 uSun; uniform float uPixel;
        void main(){
          float lit = dot(normalize(vN), uSun) * .5 + .5;
          float d = (bayer(gl_FragCoord.xy / uPixel) - .5) * .12;
          float k = smoothstep(.34, .86, lit + d); vec3 c = ${instanced ? 'mix(uShade, uLight, k)' : 'mix(uRockS, uRockL, k)'};
          ${instanced ? /* glsl */ `
          c *= .92 + vSeed * .12;
          vec2 g = abs(vN.y) > .5 ? vec2(-1.) : fract(vec2((abs(vN.x) > .5 ? vW.z : vW.x) * 1.15, vW.y * 1.15));
          float win = step(.32, g.x) * step(g.x, .62) * step(.3, g.y) * step(g.y, .72);
          float on = step(.45, fract(vSeed * 13. + floor(vW.y * 1.15) * .37 + floor((vW.x + vW.z) * 1.15) * .61));
          c = mix(c, mix(uShade * .8, mix(uShade, uAccent * 1.25, on), uNight), win);`
          : /* glsl */ `
          float snow = smoothstep(25.5, 29., vW.y + d * 34. + (lit - .5) * 5.);
          c = mix(c, mix(uShade, uLight, k), snow);`}
          float dist = length(vW - cameraPosition);
          float haze = clamp((dist - 40.) / 260., 0., .5) + smoothstep(16., -2., vW.y) * smoothstep(50., 110., dist) * .38;
          gl_FragColor = vec4(mix(c, uHaze, min(haze, .86)), 1.);
          #include <colorspace_fragment>
        }`,
    })
    const land = new Mesh(faceted, rock(false))
    land.frustumCulled = false

    const count = quality === 'high' ? 1300 : 550
    const city = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), rock(true), count)
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0)
    for (let i = 0; i < count; i++) {
      const spread = Math.pow(hash(i, 1), 0.8)
      const z = 20 - spread * 34
      const x = Math.round(((hash(i, 2) - 0.5) * 130) / 2.5) * 2.5 + (hash(i, 9) - 0.5) * 0.9
      const h = 0.7 + Math.pow(hash(i, 4), 3) * 1.7
      q.setFromAxisAngle(up, (hash(Math.round(x / 14), 5) - 0.5) * 0.5)
      m.compose(new Vector3(x, elevation(x, z) - 0.3, z), q, new Vector3(1.2 + hash(i, 6) * 1.3, h, 1.2 + hash(i, 8) * 1.3))
      city.setMatrixAt(i, m)
    }
    city.frustumCulled = false
    this.scene.add(sky, land, city)
  }

  resize(w: number, h: number, pixelRatio: number): void {
    this.camera.aspect = w / h
    this.camera.fov = w < h ? 50 : 32
    this.camera.updateProjectionMatrix()
    this.uniforms.uPixel.value = Math.max(2, Math.round(2 * pixelRatio))
  }

  paint(a: Scheme, b: Scheme, t: number): void {
    const u = this.uniforms
    const mix = (target: Color, x: string, y: string) => target.set(x).lerp(tmp.set(y), t)
    mix(u.uTop.value, a.skyTop, b.skyTop)
    mix(u.uBottom.value, a.skyBottom, b.skyBottom)
    mix(u.uHaze.value, a.skyBottom, b.skyBottom)
    mix(u.uLight.value, a.rockLight, b.rockLight)
    mix(u.uShade.value, a.rockShade, b.rockShade)
    mix(u.uAccent.value, a.lamp ?? a.accent, b.lamp ?? b.accent)
    // La roca toma el color del cielo: contrasta con el sillar claro de la ciudad y con el texto blanco.
    u.uRockL.value.copy(u.uShade.value).lerp(u.uTop.value, 0.35).lerp(u.uLight.value, 0.2)
    u.uRockS.value.copy(u.uShade.value).lerp(u.uTop.value, 0.6).multiplyScalar(0.62)
    u.uNight.value = MathUtils.lerp(a.night ?? 0, b.night ?? 0, t)
  }

  /** travel va de 0 (inicio) a 1 (contacto): la cámara rodea la ciudad y el sol cruza el cielo. */
  render(renderer: WebGLRenderer, travel: number, lift: number, view: { x: number; y: number }): void {
    const angle = -0.34 + travel * 0.72 + view.x * 0.018
    const radius = 62 + lift * 16
    this.camera.position.set(Math.sin(angle) * radius, 9 + lift * 9 - view.y * 0.7, -8 + Math.cos(angle) * radius)
    // En horizontal la cumbre queda a la derecha del nombre; en vertical, al centro.
    this.look.set(this.camera.aspect > 1 ? -19 + travel * 24 : -4 + travel * 8, 17.5 + lift * 2, -34)
    this.camera.lookAt(this.look)
    const sun = -0.9 + travel * 1.9
    this.uniforms.uSun.value.set(Math.sin(sun), 0.55, Math.cos(sun) * 0.62).normalize()
    renderer.render(this.scene, this.camera)
  }
}
const tmp = new Color()
