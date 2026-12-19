import { readFile } from 'node:fs/promises'

const notices = await Promise.all(
  ['three', '@fontsource/nunito'].map((pkg) => readFile('node_modules/' + pkg + '/LICENSE', 'utf8')),
)
export const licenses = notices.join('\n\n')
