import { buildParanoiaPrompt } from './paranoia.js';

const PROMPT_BUILDERS = {
  paranoia: buildParanoiaPrompt
};

export function getPromptBuilder(system) {
  const builder = PROMPT_BUILDERS[system];
  if (!builder) {
    throw new Error(`尚未註冊的系統提示詞：${system}`);
  }
  return builder;
}