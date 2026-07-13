# Long description: The post-training frontier, July 2026

This neo-industrial market board is a dated access and disclosure snapshot as of July 13, 2026, not a leaderboard. It compares downloadable-weight and closed or API model lines across 11 labs. It does not compare benchmark scores or rank model quality.

The board uses an ink field, warm paper text, and hazard orange for title markers and section bands. Text wordmarks identify the labs; no copied company logos are used. A diamond, `◆`, marks a model line with a reasoning or thinking mode.

The data model separates model access from recipe evidence. **Direct** means a source describes the named model's post-training. **Lineage** means the source describes an earlier or related model and must not be silently transferred to the current line. **Not disclosed** means the current recipe or algorithm was not located in the reviewed first-party sources.

## 1. DeepSeek

- **Downloadable-weight line:** DeepSeek-V4-Pro ◆.
- **Closed or API line:** No separate closed-only line documented in reviewed first-party sources.
- **Recipe scope:** Direct for DeepSeek V4.
- **Public post-training signal:** Direct for DeepSeek V4: specialist SFT and GRPO-based RL, followed by unified-model consolidation through on-policy distillation.
- **Evidence:** Primary.
- **Sources:** [DeepSeek V4 release](https://api-docs.deepseek.com/news/news260424/); [DeepSeek-V4-Pro model card and weights](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro).

## 2. Alibaba/Qwen

- **Downloadable-weight line:** Qwen3.6-35B-A3B ◆; Qwen3.6-27B ◆.
- **Closed or API line:** Qwen3.7-Max ◆; Qwen3.7-Plus.
- **Recipe scope:** Lineage for Qwen3 and Qwen3.5.
- **Public post-training signal:** Qwen3/Qwen3.5 lineage: long-CoT SFT, reasoning RL, thinking-mode fusion, general RL, and GSPO. The Qwen3.7-Max/Plus recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Qwen3.6 open-model repository](https://github.com/QwenLM/Qwen3.6); [Qwen API platform](https://qwen.ai/apiplatform); [Alibaba model lifecycle and replacement notice](https://www.alibabacloud.com/help/en/model-studio/model-depreciation); [Qwen3 technical report](https://arxiv.org/abs/2505.09388); [GSPO technical report](https://arxiv.org/abs/2507.18071).

## 3. Moonshot/Kimi

- **Downloadable-weight line:** Kimi K2.6 ◆; Kimi K2.7 Code ◆.
- **Closed or API line:** No separate closed-only line documented in reviewed first-party sources.
- **Recipe scope:** Lineage for Kimi K2 and K2 Thinking.
- **Public post-training signal:** Kimi K2/K2 Thinking lineage: online mirror descent, verifiable rewards, a self-critique rubric reward, and native INT4 post-training. The full K2.6/K2.7 recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Kimi K2.6 model page](https://www.kimi.com/ai-models/kimi-k2-6); [Kimi K2.7 Code release notes](https://www.kimi.com/code/docs/en/kimi-code/whats-new.html); [Kimi K2.7 Code model card and weights](https://huggingface.co/moonshotai/Kimi-K2.7-Code); [Kimi K2 technical report](https://arxiv.org/abs/2507.20534); [Kimi K2 Thinking model card](https://huggingface.co/moonshotai/Kimi-K2-Thinking).

## 4. Zhipu/GLM

- **Downloadable-weight line:** GLM-5.2 ◆.
- **Closed or API line:** No separate closed-only line documented in reviewed first-party sources.
- **Recipe scope:** Lineage for GLM-5 series.
- **Public post-training signal:** GLM-5-series lineage: multi-task SFT, specialized and general RL, GRPO with IcePop, and on-policy cross-stage distillation. GLM-5.2 does not separately re-disclose every stage.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [GLM-5.2 model card and weights](https://huggingface.co/zai-org/GLM-5.2); [GLM-5 technical report](https://arxiv.org/abs/2602.15763).

## 5. MiniMax

- **Downloadable-weight line:** MiniMax-M3 ◆; MiniMax-M2.7 ◆.
- **Closed or API line:** No separate closed-only line documented in reviewed first-party sources.
- **Recipe scope:** Lineage for MiniMax-M1 and MiniMax-M2 series.
- **Public post-training signal:** MiniMax-M1 lineage: CISPO. MiniMax-M2-series lineage: verifiable trajectories, artifact-aligned rewards, and Forge agent-native RL. The MiniMax-M3 recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [MiniMax-M3 model card and weights](https://huggingface.co/MiniMaxAI/MiniMax-M3); [MiniMax official model collection](https://huggingface.co/MiniMaxAI); [MiniMax-M1 and CISPO report](https://arxiv.org/abs/2506.13585); [MiniMax-M2-series report](https://arxiv.org/abs/2605.26494).

## 6. Mistral

- **Downloadable-weight line:** Mistral Medium 3.5; Mistral Large 3; Ministral 3 ◆.
- **Closed or API line:** No separate closed-only line documented in reviewed first-party sources.
- **Recipe scope:** Lineage for Ministral 3 and Magistral.
- **Public post-training signal:** Ministral 3/Magistral lineage: SFT, Online DPO, GRPO, cascade distillation, verifier rewards, and rubric judges. The Mistral Medium 3.5 recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Mistral Medium 3.5 model card](https://docs.mistral.ai/models/model-cards/mistral-medium-3-5-26-04); [Mistral current model overview](https://docs.mistral.ai/models/overview); [Ministral 3 technical report](https://arxiv.org/abs/2601.08584); [Magistral technical report](https://arxiv.org/abs/2506.10910).

## 7. Meta

- **Downloadable-weight line:** Llama 4 Scout; Llama 4 Maverick.
- **Closed or API line:** Muse Spark 1.1 ◆.
- **Recipe scope:** Lineage for Llama 4.
- **Public post-training signal:** Llama 4 historical lineage: lightweight SFT, online RL, lightweight DPO, hard-prompt curriculum, and Llama-as-judge. The Muse Spark 1.1 recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Muse Spark 1.1 first-party release](https://ai.meta.com/blog/introducing-muse-spark-meta-model-api/); [Llama 4 models and post-training](https://ai.meta.com/blog/llama-4-multimodal-intelligence/).

## 8. OpenAI

- **Downloadable-weight line:** gpt-oss-120b ◆; gpt-oss-20b ◆.
- **Closed or API line:** GPT-5.6 Sol ◆; GPT-5.6 Terra ◆; GPT-5.6 Luna ◆.
- **Recipe scope:** Direct for gpt-oss-120b and gpt-oss-20b.
- **Public post-training signal:** Direct for gpt-oss: SFT, high-compute reasoning RL, deliberative alignment, and MXFP4 quantization. The GPT-5.6 algorithm is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [gpt-oss release and recipe](https://openai.com/index/introducing-gpt-oss/); [gpt-oss technical report](https://arxiv.org/abs/2508.10925); [GPT-5.6 announcement](https://openai.com/index/gpt-5-6/).

## 9. Anthropic

- **Downloadable-weight line:** No open-weight Claude located in reviewed first-party sources.
- **Closed or API line:** Claude Fable 5 ◆; Claude Mythos 5; Claude Opus 4.8 ◆.
- **Recipe scope:** Lineage for Constitutional AI/RLAIF.
- **Public post-training signal:** Historical Constitutional AI/RLAIF lineage: supervised self-critique and revision, preference modeling from AI feedback, and RL. The Claude 5 base recipe is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Claude Fable 5 and Mythos 5 release](https://www.anthropic.com/news/claude-fable-5-mythos-5); [Fable 5 redeployment and access update](https://www.anthropic.com/news/redeploying-fable-5); [Claude Opus 4.8 release](https://www.anthropic.com/news/claude-opus-4-8); [Constitutional AI and RLAIF paper](https://arxiv.org/abs/2212.08073).

## 10. Google DeepMind

- **Downloadable-weight line:** No open-weight Gemini located in reviewed first-party sources.
- **Closed or API line:** Gemini 3.5 Flash ◆; Gemini 3.1 Pro ◆.
- **Recipe scope:** Lineage for Gemini 2.5.
- **Public post-training signal:** Gemini 2.5 lineage: SFT, reward modeling, increased RL compute, verifiable rewards, and model-based generative rewards. The Gemini 3.x algorithm is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Gemini 3.5 Flash model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash); [Gemini 3.1 Pro announcement](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-1-pro/); [Gemini 2.5 technical report](https://arxiv.org/abs/2507.06261).

## 11. SpaceXAI / xAI

- **Downloadable-weight line:** No open Grok 4.5 weights offered in reviewed first-party sources.
- **Closed or API line:** Grok 4.5 ◆.
- **Recipe scope:** Direct for Grok 4.5.
- **Public post-training signal:** Direct for Grok 4.5: RL over hundreds of thousands of tasks, automated and model-based grading, and highly asynchronous many-hour agentic rollouts. The algorithm name is not disclosed.
- **Evidence:** Primary, Not Disclosed.
- **Sources:** [Grok 4.5 first-party release](https://x.ai/news/grok-4-5); [Grok 4 lineage](https://x.ai/news/grok-4).


The detailed SVG includes evidence and recipe-scope labels. The simplified README SVG preserves the 11-lab access overview at GitHub width. The semantic HTML table and machine-readable JSON carry the full source list and recipe notes.
