/* Keeps code and glossary terms intact around Chrome's on-device translator. */
(function (root) {
  const codeIdentifiers = String.raw`[a-z][a-z\d]*(?:[A-Z][a-z\d]*)+|[A-Z][A-Z\d]*(?:_[A-Z\d]+)+`;
  function glossaryTerms(text) {
    const terms = new Map();
    for (const line of text.split('\n')) {
      const split = line.indexOf('=');
      if (split < 1) continue;
      const source = line.slice(0, split).trim(),
        target = line.slice(split + 1).trim();
      if (source && target) terms.set(source, target);
    }
    return terms;
  }
  function withTerms(translator, glossary = '') {
    const terms = glossaryTerms(glossary);
    const literal = Array.from(terms.keys())
      .sort((a, b) => b.length - a.length)
      .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    const bounded =
      '(?<![\\p{L}\\p{N}_])(?:' + (literal ? literal + '|' : '') + codeIdentifiers + ')(?![\\p{L}\\p{N}_])';
    const matches = new RegExp('`[^`\\n]{1,200}`|' + bounded, 'gu');
    return {
      async translate(text, options) {
        if (terms.has(text.trim())) return terms.get(text.trim());
        if (/dubdojoterm\d+end/i.test(text)) return translator.translate(text, options);
        const replacements = [];
        const protectedText = text.replace(matches, (match) => {
          const replacement = terms.get(match) ?? match;
          const index = replacements.push(replacement) - 1;
          return 'DUBDOJOTERM' + index + 'END';
        });
        if (!replacements.length) return translator.translate(text, options);
        const output = await translator.translate(protectedText, options);
        const seen = new Set();
        let valid = true;
        const restored = output.replace(/dubdojoterm(\d+)end/gi, (marker, index) => {
          const position = Number(index);
          if (position >= replacements.length || seen.has(position)) {
            valid = false;
            return marker;
          }
          seen.add(position);
          return replacements[position];
        });
        return valid && seen.size === replacements.length ? restored : translator.translate(text, options);
      },
      destroy() {
        translator.destroy();
      },
    };
  }
  root.DubDojoTranslation = { withTerms };
})(globalThis);
