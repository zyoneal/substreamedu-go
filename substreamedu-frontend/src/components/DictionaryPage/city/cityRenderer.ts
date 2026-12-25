import type { World, Rgb } from '../../HomePage/scene/timeline.logic';
import { Building } from './plan';
import { CELL, CLOSE, Label } from './labels';

/** Height of a dimmed building. */
export const SUNK = 0.3;
/** Even an empty plot rises that much when its word is selected. */
export const RAISED = 1.6;

const VERTEX = `#version 300 es
#define SUNK ${SUNK}
#define RAISED ${RAISED}
layout(location=0) in vec4 corner;   // position and face: 0 +z, 1 -z, 2 +x, 3 -x, 4 roof
layout(location=1) in vec4 plot;     // x, z, height, delay
layout(location=2) in vec4 look;     // level, label, state before, state now
layout(location=3) in vec2 aspects;  // width of the two texts divided by their height
uniform mat4 view;
uniform float seconds, blend, shadow;
uniform int chosen;
flat out int close;
out vec2 wall;
out vec3 world;
flat out vec4 info;
flat out vec2 text;
flat out float tall;
void main() {
  float t = clamp((seconds - plot.w) / 0.8, 0.0, 1.0);
  float rise = 1.0 + 1.9 * pow(t - 1.0, 3.0) + 0.9 * pow(t - 1.0, 2.0);
  info = vec4(look.xy, mix(look.z, look.w, blend), corner.w);
  // Dimmed buildings sink, so nothing stands in front of the found word.
  tall = mix(min(plot.z, SUNK), plot.z, clamp(info.z, 0.0, 1.0)) * max(rise, 0.0);
  tall = mix(tall, max(tall, RAISED), clamp(info.z - 1.0, 0.0, 1.0) * float(gl_InstanceID == chosen));
  close = gl_InstanceID == chosen ? 1 : 0;
  float scale = look.x > 1.5 ? 0.92 * smoothstep(0.0, 0.6, t) : step(0.001, t);
  vec3 p = vec3(corner.x * scale, corner.y * tall, corner.z * scale);
  int face = int(corner.w);
  float across = face == 0 || face == 4 ? corner.x : face == 1 ? -corner.x : face == 2 ? -corner.z : corner.z;
  wall = vec2(across + 0.5, face == 4 ? 0.5 - corner.z : p.y);
  world = p + vec3(plot.x, 0.0, plot.y);
  if (shadow > 0.5) world = vec3(world.x - p.y * 0.62, 0.004, world.z - p.y * 0.34);
  text = aspects;
  gl_Position = view * vec4(world, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 wall;
in vec3 world;
flat in vec4 info;
flat in vec2 text;
flat in float tall;
flat in int close;
uniform sampler2D atlas, closeup;
uniform vec3 colors[4];  // room, front, side, roof
uniform vec3 gold, ink;
uniform vec4 fog;        // focus, start, end
uniform vec2 cells;      // columns and rows of the atlas
uniform float shadow;
out vec4 color;

float letters(int side, vec2 at) {
  if (info.y < 0.0) return 0.0;
  float cell = info.y * 2.0 + float(side);
  vec2 corner = vec2(mod(cell, cells.x), floor(cell / cells.x));
  float used = min((side == 0 ? text.x : text.y) * ${(CELL.height / CELL.width).toFixed(4)}, 1.0);
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  vec2 rim = vec2(${(2 / CELL.width).toFixed(4)}, 0.05); // Never touches the next text.
  vec2 spot = clamp(at * vec2(used, 1.0), rim, vec2(used, 1.0) - rim);
  if (close == 1) return texture(closeup, vec2(spot.x, (spot.y + float(side)) * 0.5)).r * inside.x * inside.y;
  return texture(atlas, (corner + spot) / cells).r * inside.x * inside.y;
}

void main() {
  float mist = smoothstep(fog.z, fog.w, length(world.xz - fog.xy));
  if (shadow > 0.5) { color = vec4(pow(mix(colors[0] * 0.42, colors[0], mist), vec3(1.0 / 2.2)), 1.0); return; }
  int face = int(info.w);
  int side = face == 0 || face == 1 || face == 4 ? 0 : 1;
  bool fresh = info.x > 1.5;
  bool growing = info.x > 0.5 && !fresh;
  float aspect = side == 0 ? text.x : text.y;
  float picked = clamp(info.z - 1.0, 0.0, 1.0);

  float letter = 0.0;
  if (face == 4) {
    float size = min(0.84 / aspect, 0.42);
    letter = fresh ? letters(0, (wall - 0.5) / vec2(size * aspect, -size) + 0.5) : 0.0;
  } else if (tall > 0.5) {
    float size = min(0.8, (tall - 0.24) / aspect);
    letter = letters(side, vec2((wall.y - tall * 0.5) / (size * aspect), (wall.x - 0.5) / size) + 0.5);
  }

  vec3 paint = face == 4 ? colors[3] : side == 0 ? colors[1] : colors[2];
  vec3 type = side == 0 ? ink : colors[1];
  if (growing) {
    paint = face == 4 ? colors[3] : mix(colors[0], colors[3], side == 0 ? 0.62 : 0.3);
    type = colors[1];
  }
  if (fresh) {
    vec2 rim = smoothstep(vec2(0.43), vec2(0.43) + max(fwidth(wall), vec2(0.004)), abs(wall - 0.5));
    paint = face == 4 ? mix(mix(colors[0], colors[3], 0.1), colors[1], max(rim.x, rim.y) * 0.62) : mix(colors[0], colors[1], 0.3);
    type = colors[1];
  }
  paint = mix(paint, face == 4 ? gold : gold * (side == 0 ? 1.0 : 0.72), picked);
  type = mix(type, ink, picked);
  vec3 result = mix(paint, type, letter);
  if (face != 4 && !fresh) result *= mix(0.5, 1.0, smoothstep(0.0, 1.5, world.y));
  result = mix(mix(colors[0], result, 0.2), result, clamp(info.z, 0.0, 1.0));
  color = vec4(pow(mix(result, colors[0], mist), vec3(1.0 / 2.2)), 1.0);
}`;

/** Five faces: nobody sees a building from below. */
const FACES: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]],
  [[0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]],
  [[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]],
  [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5]],
  [[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]],
];
const BOX = new Float32Array(FACES.flatMap((corners, face) => [0, 1, 2, 0, 2, 3].flatMap(i => [...corners[i], face])));
const VERTICES = BOX.length / 4;
const FIELDS = 10;
const LABEL = 5;
const BEFORE = 6;
const NOW = 7;
const ASPECT = 8;
const LEVELS = { mastered: 0, learning: 1, new: 2 } as const;
const UNIFORMS = ['view', 'seconds', 'blend', 'shadow', 'chosen', 'atlas', 'closeup', 'colors', 'gold', 'ink', 'fog', 'cells'] as const;

export interface CityFrame {
  readonly view: Float32Array;
  /** Seconds since the city began to rise. */
  readonly seconds: number;
  /** 0..1 on the way from the previous states to the current ones. */
  readonly blend: number;
  readonly fog: readonly [number, number, number, number];
}

export function createCityRenderer(gl: WebGL2RenderingContext, buildings: readonly Building[], world: World, gold: Rgb, ink: Rgb) {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program was not created');
  const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('WebGL shader was not created');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(shaders.map(shader => gl.getShaderInfoLog(shader)).join(' ') || 'WebGL program did not link');
  }
  gl.useProgram(program);
  const at = {} as Record<typeof UNIFORMS[number], WebGLUniformLocation | null>;
  UNIFORMS.forEach(name => { at[name] = gl.getUniformLocation(program, name); });

  const box = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, box);
  gl.bufferData(gl.ARRAY_BUFFER, BOX, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

  const data = new Float32Array(buildings.length * FIELDS);
  buildings.forEach(({ x, z, height, far, word }, i) => {
    data.set([x, z, height, Math.min(1.5, far * 0.06), LEVELS[word.level], -1, 1, 1, 1, 1], i * FIELDS);
  });
  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  ([[1, 4, 0], [2, 4, 4], [3, 2, 8]] as const).forEach(([place, size, offset]) => {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, FIELDS * 4, offset * 4);
    gl.vertexAttribDivisor(place, 1);
  });

  const side = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
  const columns = side / CELL.width;
  const rows = side / CELL.height;
  const smoother = gl.getExtension('EXT_texture_filter_anisotropic');
  const createTexture = (unit: number, width: number, height: number, levels: number) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.R8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (smoother) gl.texParameterf(gl.TEXTURE_2D, smoother.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  };
  const textures = [createTexture(0, side, side, 3), createTexture(1, CLOSE.width, CLOSE.height * 2, 4)];
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  gl.uniform1i(at.atlas, 0);
  gl.uniform1i(at.closeup, 1);
  gl.uniform1i(at.chosen, -1);
  gl.uniform2f(at.cells, columns, rows);
  gl.uniform3fv(at.colors, world.flatMap(color => [...color]));
  gl.uniform3fv(at.gold, [...gold]);
  gl.uniform3fv(at.ink, [...ink]);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  const clear = world[0].map(value => Math.pow(value, 1 / 2.2));
  gl.clearColor(clear[0], clear[1], clear[2], 1);

  const upload = () => gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);

  return {
    /** How many buildings can carry a text at the same time. */
    labels: Math.floor(columns * rows / 2),
    write(slot: number, which: 0 | 1, label: Label) {
      const cell = slot * 2 + which;
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (cell % columns) * CELL.width, Math.floor(cell / columns) * CELL.height, gl.RED, gl.UNSIGNED_BYTE, label.canvas);
      return label.aspect;
    },
    /** Sharp texts for the building the camera flies to; -1: none. */
    choose(building: number, labelOf?: (which: 0 | 1) => Label) {
      gl.uniform1i(at.chosen, building);
      if (building < 0 || !labelOf) return;
      gl.activeTexture(gl.TEXTURE1);
      const aspects = ([0, 1] as const).map(which => {
        const { canvas, aspect } = labelOf(which);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, which * CLOSE.height, gl.RED, gl.UNSIGNED_BYTE, canvas);
        return aspect;
      });
      gl.generateMipmap(gl.TEXTURE_2D);
      data.set(aspects, building * FIELDS + ASPECT);
      if (data[building * FIELDS + LABEL] < 0) data[building * FIELDS + LABEL] = 0;
      upload();
    },
    /** Hangs the text of a slot on a building; -1 takes it down. */
    label(building: number, slot: number, front = 1, back = 1) {
      data[building * FIELDS + LABEL] = slot;
      data[building * FIELDS + ASPECT] = front;
      data[building * FIELDS + ASPECT + 1] = back;
    },
    labelsReady() {
      gl.activeTexture(gl.TEXTURE0);
      gl.generateMipmap(gl.TEXTURE_2D);
      upload();
    },
    /** 0 dimmed, 1 usual, 2 selected. */
    states(stateOf: (index: number) => number, blend: number) {
      for (let i = 0; i < buildings.length; i += 1) {
        const at = i * FIELDS;
        data[at + BEFORE] += (data[at + NOW] - data[at + BEFORE]) * blend;
        data[at + NOW] = stateOf(i);
      }
      upload();
    },
    resize(width: number, height: number) {
      const { canvas } = gl;
      const size = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
      if (canvas.width === size[0] && canvas.height === size[1]) return;
      [canvas.width, canvas.height] = size;
      gl.viewport(0, 0, size[0], size[1]);
    },
    draw({ view, seconds, blend, fog }: CityFrame) {
      gl.uniformMatrix4fv(at.view, false, view);
      gl.uniform1f(at.seconds, seconds);
      gl.uniform1f(at.blend, blend);
      gl.uniform4f(at.fog, ...fog);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      gl.uniform1f(at.shadow, 1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, VERTICES, buildings.length);
      gl.enable(gl.CULL_FACE);
      gl.uniform1f(at.shadow, 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, VERTICES, buildings.length);
    },
    dispose() {
      textures.forEach(texture => gl.deleteTexture(texture));
      gl.deleteBuffer(box);
      gl.deleteBuffer(instances);
      shaders.forEach(shader => gl.deleteShader(shader));
      gl.deleteProgram(program);
    },
  };
}

export type CityRenderer = ReturnType<typeof createCityRenderer>;
