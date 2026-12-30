import { FIELD_SIZE, textField } from './sdf';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shader';
import type { Frame } from './timeline.logic';

const UNIFORMS = ['R', 'off', 'zoom', 'th', 'el', 'dist', 'mph', 'ero', 'city', 'wall', 'tm', 'ph', 'C', 'tgt', 'aa', 'depth'] as const;
type Uniform = typeof UNIFORMS[number];

export interface Camera { angle: number; elevation: number; distance: number; zoom: number; depth?: number }

export interface SceneRenderer {
  /** Replaces one text of the sculpture. */
  write(layer: number, lines: readonly [string, string], height?: number): void;
  resize(width: number, height: number): void;
  draw(frame: Frame, camera: Camera, seconds: number, refined: boolean): void;
  dispose(): void;
}

const pause = () => new Promise<void>(resolve => { window.setTimeout(resolve, 0); });

/** Builds the scene without long blocking work. Resolves to null when it was cancelled on the way. */
export async function createRenderer(
  gl: WebGL2RenderingContext, sides: ReadonlyArray<readonly [string, string]>, cancelled: () => boolean,
  heights: readonly number[] = [],
): Promise<SceneRenderer | null> {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program was not created');
  const shaders = ([[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('WebGL shader was not created');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R16F, FIELD_SIZE, FIELD_SIZE, sides.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const write: SceneRenderer['write'] = (layer, lines, height) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, FIELD_SIZE, FIELD_SIZE, 1, gl.RED, gl.FLOAT, textField(lines, height));
  };
  for (let i = 0; i < sides.length; i += 1) {
    await pause();
    if (cancelled()) return null;
    write(i, sides[i], heights[i]);
  }

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise<void>(resolve => { window.setTimeout(resolve, 16); });
    if (cancelled()) return null;
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shaders[1]) || gl.getProgramInfoLog(program) || 'WebGL program did not link');
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = {} as Record<Uniform, WebGLUniformLocation | null>;
  UNIFORMS.forEach(name => { at[name] = gl.getUniformLocation(program, name); });

  return {
    write,
    resize(width, height) {
      const { canvas } = gl;
      const size = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
      if (canvas.width === size[0] && canvas.height === size[1]) return; // Resizing clears the picture.
      [canvas.width, canvas.height] = size;
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(frame, camera, seconds, refined) {
      gl.uniform2f(at.R, gl.canvas.width, gl.canvas.height);
      gl.uniform2f(at.off, frame.offset[0], frame.offset[1]);
      gl.uniform1f(at.zoom, camera.zoom);
      gl.uniform1f(at.th, camera.angle);
      gl.uniform1f(at.el, camera.elevation);
      gl.uniform1f(at.dist, camera.distance);
      gl.uniform1f(at.depth, camera.depth ?? 1);
      gl.uniform1f(at.mph, frame.morph);
      gl.uniform1f(at.ero, frame.erosion);
      gl.uniform1f(at.city, frame.city);
      gl.uniform1f(at.wall, frame.wall);
      gl.uniform1f(at.tm, seconds);
      gl.uniform2f(at.ph, frame.phrases[0], frame.phrases[1]);
      gl.uniform3fv(at.C, frame.world.reduce<number[]>((all, color) => all.concat(color), []));
      gl.uniform3f(at.tgt, frame.target[0], frame.target[1], frame.target[2]);
      gl.uniform1f(at.aa, refined ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      shaders.forEach(shader => gl.deleteShader(shader));
      gl.deleteProgram(program);
    },
  };
}
