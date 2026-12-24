/** Saves a CSV that the API made as a file on her computer. */
export function downloadCsv(csv: string, name: string) {
  // Response.text() decodes away the UTF-8 preamble. Excel needs it in the file.
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dar-khadija-${name}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
