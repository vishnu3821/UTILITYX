declare module 'clean-css' {
  interface MinifyOutput {
    styles: string;
    errors: string[];
    warnings: string[];
  }
  interface Options {
    level?: number | Record<string, unknown>;
    compatibility?: string | Record<string, unknown>;
    [key: string]: unknown;
  }
  class CleanCSS {
    constructor(options?: Options);
    minify(source: string | Record<string, string>): MinifyOutput;
  }
  export default CleanCSS;
}
