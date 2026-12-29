declare module 'js-beautify' {
  const beautify: {
    html: (source: string, options?: Record<string, unknown>) => string;
    css: (source: string, options?: Record<string, unknown>) => string;
    js: (source: string, options?: Record<string, unknown>) => string;
  };
  export default beautify;
}

declare module 'pdfjs-dist/build/pdf.mjs';
