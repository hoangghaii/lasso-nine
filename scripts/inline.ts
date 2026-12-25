/** Puts the built script and styles inside the page, so one file is the whole game. */
export function inline(page: string, read: (path: string) => string): string {
  let script = '';
  const html = page
    .replace(/[ \t]*<script type="module"[^>]* src="\.\/([^"]+)"><\/script>\n?/g, (_, path: string) => {
      // Text that would end the script element early.
      script += read(path).replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--');
      return '';
    })
    .replace(/<link rel="stylesheet"[^>]* href="\.\/([^"]+)">/g, (_, path: string) => `<style>\n${read(path)}</style>`)
    .replace('</body>', () => `<script type="module">\n${script}</script>\n</body>`);
  if (!script || /(src|href)="\.\//.test(html)) throw new Error('the page still needs other files');
  return html;
}
