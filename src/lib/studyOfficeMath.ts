// Office equations encode the operator in the XML structure, not the text runs.
// In particular, traversing m:t alone would turn 1/2 into 12 and x² into x2.
export function officeMath(element: Element): string {
  const children = Array.from(element.children);
  const child = (key: string) => children.find(el => el.localName === key);
  const read = (key: string) => {
    const el = child(key);
    return el ? officeMath(el) : '';
  };
  const name = element.localName;
  const property = (key: string, fallback: string) => {
    const p = Array.from(child(name + 'Pr')?.children || []).find(e => e.localName === key);
    return p?.getAttribute('m:val') ?? p?.getAttribute('val') ?? fallback;
  };
  const scripts = () => (child('sub') ? '_{' + read('sub') + '}' : '') +
    (child('sup') ? '^{' + read('sup') + '}' : '');
  switch (name) {
    case 't': return element.textContent || '';
    case 'f': return '\\frac{' + read('num') + '}{' + read('den') + '}';
    case 'rad': {
      const degree = read('deg');
      return '\\sqrt' + (degree ? '[' + degree + ']' : '') + '{' + read('e') + '}';
    }
    case 'sSup': case 'sSub': case 'sSubSup': return '{' + read('e') + '}' + scripts();
    case 'nary': return property('chr', '∫') + scripts() + ' ' + read('e');
    case 'd': return property('begChr', '(') + children.filter(c => c.localName === 'e')
      .map(officeMath).join(property('sepChr', '|')) + property('endChr', ')');
    case 'bar': return '\\overline{' + read('e') + '}';
    case 'm': return '\\begin{matrix}' + children.filter(c => c.localName === 'mr')
      .map(officeMath).join(' \\\\ ') + '\\end{matrix}';
    case 'mr': return children.filter(c => c.localName === 'e').map(officeMath).join(' & ');
    default: return children.filter(e => !e.localName.endsWith('Pr')).map(officeMath).join('');
  }
}
