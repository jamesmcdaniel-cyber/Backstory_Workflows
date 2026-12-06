import { skillMdPath } from './pluginFormat.js';

export const isRuntimePath = (path) => /^(?:SKILL\.md|settings\.json|references\/[a-z0-9-]+\.md|scripts\/(?!test_)[a-z][a-z0-9_]*\.py|assets\/brief-template\.html)$/.test(path);

export function skillRuntimeFiles(plugin, files) {
  const prefix = skillMdPath(plugin).slice(0, -'SKILL.md'.length);
  return Object.entries(files)
    .filter(([path]) => path.startsWith(prefix) && isRuntimePath(path.slice(prefix.length)))
    .map(([path, content]) => ({ path: path.slice(prefix.length), content }));
}
