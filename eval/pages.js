/** What the pages of the invented documents are written with, in every language. */
export const table = (columns, ...rows) => `<table><tr>${columns.map((column) => `<th>${column}</th>`).join('')}</tr>
  ${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table>`;

export const documentHtml = (pages, language) => `<!doctype html><html lang="${language}"><meta charset="utf-8"><style>
  @page { size: A4; margin: 0; } * { box-sizing: border-box; }
  body { margin: 0; background: #fff; font: 15px/1.5 "Liberation Sans", Arial, sans-serif; }
  .page { width: 794px; height: 1122px; padding: 70px; overflow: hidden; } .page + .page { break-before: page; }
  table { width: 100%; margin: 20px 0; border-collapse: collapse; } th, td { padding: 8px; border: 1px solid #777; text-align: left; }
  .hidden { color: #fff; font-size: 6px; } small { font-size: 12px; }
</style>${pages.map((page) => `<section class="page">${page}</section>`).join('')}</html>`;
