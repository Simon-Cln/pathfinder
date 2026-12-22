/** A CV kept as text, given back as the file the analysis expects. */
export function textFile(name: string, text: string): File {
  return new File([text], `${name.replace(/\.[^.]+$/, '')}.txt`, { type: 'text/plain' });
}
