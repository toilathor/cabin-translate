declare module '@diffusionstudio/piper-wasm/build/piper_phonemize.js' {
  const createPiperPhonemize: (opts: {
    print: (line: string) => void;
    printErr: (msg: string) => void;
    locateFile: (file: string) => string;
  }) => Promise<{ callMain(args: string[]): void }>;
  export default createPiperPhonemize;
}
