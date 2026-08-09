/**
 * @file glsl.d.ts
 * @description Ambient TypeScript declaration importing .glsl files as default-exported strings
 * @author Tomi-Tom
 */

declare module '*.glsl' {
  const value: string;
  export default value;
}
