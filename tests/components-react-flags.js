export function applyReactFlags(actual) {
  const flags = globalThis.__reactFlags || (globalThis.__reactFlags = { freeze: 0, doubleEffect: false, skipEffect: false })
  return {
    ...actual,
    useRef(init) {
      const ref = actual.useRef(init)
      if (flags.freeze > 0 && init === null) {
        flags.freeze -= 1
        Object.defineProperty(ref, "current", {
          configurable: true,
          get() {
            return null
          },
          set() {},
        })
      }
      return ref
    },
    useEffect(fn, deps) {
      if (flags.skipEffect) return actual.useEffect(() => {}, deps)
      if (!flags.doubleEffect) return actual.useEffect(fn, deps)
      return actual.useEffect(() => {
        fn()
        return fn()
      }, deps)
    },
  }
}
