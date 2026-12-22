// happy-dom has an IntersectionObserver that never reports, so a code block under it would wait
// for the reader for good. Without one a block is drawn as it mounts; `near.test.tsx` brings its own.
Reflect.deleteProperty(globalThis, "IntersectionObserver");
