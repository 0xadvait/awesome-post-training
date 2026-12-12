<div align="center">

# Awesome LLM Post-Training

<p><strong>Papers, methods, model recipes, systems, and the evidence behind modern language-model post-training.</strong></p>

[![Edition](https://img.shields.io/badge/edition-July%202026-EC4A1F)](status.md)
[![Working papers](https://img.shields.io/badge/working%20papers-46-222222)](#papers)
[![Frontier labs](https://img.shields.io/badge/frontier%20labs-11-222222)](#july-2026-ecosystem-map)
[![Visual reader](https://img.shields.io/badge/visual%20reader-live-2E7D32)](https://awesome-post-training-reader.vercel.app)
[![Contributions](https://img.shields.io/badge/contributions-welcome-5C6AC4)](CONTRIBUTING.md)

</div>

A July 2026 successor to [mbzuai-oryx/Awesome-LLM-Post-training](https://github.com/mbzuai-oryx/Awesome-LLM-Post-training), rebuilt around the question that now matters: **how do labs turn a pretrained model into a reasoner, tool user, and agent?**

This edition keeps the original project's browseable Awesome-list utility, then adds a dated lab/model map, a 13-chapter visual field guide, typed source records, and explicit separation between direct recipe disclosures and historical lineage.

> **Working edition:** entries below are curated and source-linked, but the first release is not frozen. The structured review ledger currently has 0 release-accepted claims. Treat the list as a transparent build, not a finished census. See [project status](status.md).

## July 2026 ecosystem map

<a href="figures/atlas/company-market-map-2026-07.svg">
  <img src="figures/atlas/company-market-map-2026-07-readme.svg" width="100%" alt="July 13, 2026 market map comparing downloadable-weight and closed or API model lines across 11 frontier labs. It is an access snapshot, not a model-quality ranking.">
</a>

The downloadable-weight side includes current lines from DeepSeek, Qwen, Kimi, GLM, MiniMax, and Mistral. OpenAI maintains its separate `gpt-oss` line, while Meta's last documented downloadable family is shown separately from Muse Spark 1.1.

- [Detailed market board](figures/atlas/company-market-map-2026-07.svg)
- [Semantic map and methodology](ecosystem/README.md)
- [Machine-readable 11-lab snapshot](ecosystem/data/labs.json)
- [Long description and source links](figures/atlas/company-market-map-2026-07.long.md)

## Contents

- [July 2026 ecosystem map](#july-2026-ecosystem-map)
- [Start here](#start-here)
- [Surveys and visual guides](#surveys-and-visual-guides)
- [Papers](#papers)
- [Frameworks and systems](#frameworks-and-systems)
- [Agent environments and evaluation artifacts](#agent-environments-and-evaluation-artifacts)
- [Model recipes and organizations](#model-recipes-and-organizations)
- [Data, evidence, and maintenance](#data-evidence-and-maintenance)
- [Contributing](#contributing)
- [Citation and licenses](#citation-and-licenses)

## Start here

| Resource | Best for | Open |
| --- | --- | --- |
| **Visual field guide** | Learning the mathematics, algorithms, systems, and frontier in a deliberate chapter sequence | [Read the 13-chapter guide](https://awesome-post-training-reader.vercel.app) |
| **Awesome paper list** | Finding source-linked research by post-training mechanism | [Browse the papers](#papers) |
| **Ecosystem atlas** | Comparing current weight access and public recipe disclosure across 11 labs | [Open the map](figures/atlas/company-market-map-2026-07.svg) |
| **Structured evidence** | Auditing claims, exact locators, artifacts, dates, and review state | [Inspect the data](data/) |

<a href="https://awesome-post-training-reader.vercel.app">
  <img src="figures/reader/decade-of-post-training-2017-2026.png" width="100%" alt="Timeline of major post-training releases from 2017 through 2026.">
</a>

## Surveys and visual guides

### Visual field guide

**[Post-Training: a visual field guide to RL for language models](https://awesome-post-training-reader.vercel.app)** is the companion explanation layer: 13 chapters, terminology, equations, diagrams, references, and a locally verified 112-paper/PDF baseline.

### Surveys

- **[A Survey on Post-training of Large Language Models](https://arxiv.org/abs/2503.06072)** (2025-03-08)
- **[LLM Post-Training: A Deep Dive into Reasoning Large Language Models](https://arxiv.org/abs/2502.21321)** (2025-02-28)
- **[From System 1 to System 2: A Survey of Reasoning Large Language Models](https://arxiv.org/abs/2502.17419)** (2025-02-25)
- **[Towards Large Reasoning Models: A Survey of Reinforced Reasoning with Large Language Models](https://arxiv.org/abs/2501.09686)** (2025-01-16)
- **[Reinforcement Learning with Human Feedback: A Survey](https://arxiv.org/abs/2304.04989)** (2023-04-12)

A new literature review, **LLM Post-Training in 2026: Methods, Systems, and an Evidence Map of Model Recipes**, is in preparation. No manuscript or PDF is claimed yet.

## Papers

The working corpus contains **46 source-linked papers** across 7 populated taxonomy lanes. Canonical shards contain one paper record per scholarly work; cross-cutting mechanisms remain attached through structured categories and claims rather than duplicate list entries. Entries are sorted newest first within each mechanism.

### 01. Data and trajectory construction <sub>7 papers</sub>

Demonstrations, synthetic data, preference collection, rollout filtering, and trajectory generation.

- **[LIMA: Less Is More for Alignment](https://arxiv.org/pdf/2305.11206v1)** (2023): LIMA studies supervised alignment by fine-tuning a pretrained language model on one thousand manually curated prompt-response demonstrations without preference optimization or RL.
- **[Constitutional AI: Harmlessness from AI Feedback](https://arxiv.org/pdf/2212.08073v1)** (2022): Constitutional AI builds self-critique and revision trajectories for supervised learning, then collects AI preferences and performs reinforcement learning from an AI-trained preference model.
- **[STaR: Bootstrapping Reasoning With Reasoning](https://arxiv.org/pdf/2203.14465v2)** (2022): STaR repeatedly generates rationales, filters them by correct final answers, optionally rationalizes with the answer revealed, and fine-tunes from the original model.
- **[Training language models to follow instructions with human feedback](https://arxiv.org/pdf/2203.02155v1)** (2022): InstructGPT uses labeler demonstrations for supervised fine-tuning, rankings of model completions for reward modeling, and PPO with a pretraining-data mix.
- **[WebGPT: Browser-assisted question-answering with human feedback](https://arxiv.org/pdf/2112.09332v3)** (2021): WebGPT combines browser demonstrations and behavior cloning with human-preference reward modeling, reward-ranked rejection sampling, and PPO in an interactive text environment.
- **[Sequence-Level Knowledge Distillation](https://arxiv.org/pdf/1606.07947v4)** (2016): Sequence-level knowledge distillation trains a student on fixed teacher beam-search outputs, optionally interpolated toward reference sequences, using an offline sequence objective.
- **[A Reduction of Imitation Learning and Structured Prediction to No-Regret Online Learning](https://arxiv.org/pdf/1011.0686v3)** (2010): DAgger iteratively samples trajectories under a learner and expert mixture, labels visited states with expert actions, aggregates those data, and retrains a policy.

### 02. Off-policy learning <sub>6 papers</sub>

Supervised fine-tuning, direct preference objectives, distillation, and other updates over fixed data.

- **[Chunks as Arms: Multi-Armed Bandit-Guided Sampling for Long-Context LLM Preference Optimization](https://arxiv.org/pdf/2508.13993v2)** (2025): LongMab-PO treats long-context chunks as multi-armed bandit arms with UCB-guided rollouts to sample informative chunks and generate diverse responses for offline long-context DPO training (ACL 2026 Main, Oral). [code](https://github.com/NEUIR/LongMab-PO)
- **[SimPO: Simple Preference Optimization with a Reference-Free Reward](https://arxiv.org/pdf/2405.14734v3)** (2024): SimPO trains offline on chosen-rejected pairs with a length-normalized average log-probability reward and a target margin, without a reference model.
- **[Is DPO Superior to PPO for LLM Alignment? A Comprehensive Study](https://arxiv.org/pdf/2404.10719v3)** (2024): This controlled study compares offline DPO against online PPO, analyzes DPO distribution shift, and identifies reward normalization and implementation choices affecting PPO.
- **[ORPO: Monolithic Preference Optimization without Reference Model](https://arxiv.org/pdf/2403.07691v2)** (2024): ORPO combines supervised likelihood on chosen responses with an odds-ratio penalty on rejected responses in one offline, reference-free preference fine-tuning stage.
- **[KTO: Model Alignment as Prospect Theoretic Optimization](https://arxiv.org/pdf/2402.01306v4)** (2024): KTO aligns a language model offline from individually labeled desirable and undesirable responses using a reference-relative utility objective rather than paired preferences.
- **[Direct Preference Optimization: Your Language Model is Secretly a Reward Model](https://arxiv.org/pdf/2305.18290v3)** (2023): DPO optimizes a language policy directly from fixed chosen-rejected response pairs with a reference-policy log-ratio classification loss and no online sampling during fine-tuning.

### 03. On-policy learning <sub>9 papers</sub>

PPO, GRPO-family methods, online preference optimization, and learning from current-policy rollouts.

- **[Teaching LLMs to Learn Tool Trialing and Execution through Environment Interaction](https://arxiv.org/pdf/2601.12762v1)** (2026): ToolMaster shifts tool learning from static trajectory imitation to a trial-and-execution paradigm where LLMs explore tools and self-correct via environment interaction, using SFT followed by GRPO. [code](https://github.com/NEUIR/ToolMaster)
- **[DAPO: An Open-Source LLM Reinforcement Learning System at Scale](https://arxiv.org/pdf/2503.14476v2)** (2025): DAPO samples groups of current-policy mathematical solutions and combines asymmetric clipping, dynamic sampling, token-level loss, and overlong reward shaping.
- **[REINFORCE++: Stabilizing Critic-Free Policy Optimization with Global Advantage Normalization](https://arxiv.org/pdf/2501.03262v9)** (2025): REINFORCE++ removes the critic and normalizes current-policy sequence advantages across a global batch, with a baseline variant for group-sampled reasoning and agent tasks.
- **[Back to Basics: Revisiting REINFORCE Style Optimization for Learning from Human Feedback in LLMs](https://arxiv.org/pdf/2402.14740v2)** (2024): The work formulates each completion as one action and evaluates REINFORCE variants, including a leave-one-out baseline built from multiple current-policy samples per prompt.
- **[DeepSeekMath: Pushing the Limits of Mathematical Reasoning in Open Language Models](https://arxiv.org/pdf/2402.03300v3)** (2024): DeepSeekMath introduces GRPO, which samples groups of current-policy solutions, normalizes group-relative rewards, and studies both outcome- and process-supervised mathematical RL without a separate critic.
- **[Training a Helpful and Harmless Assistant with Reinforcement Learning from Human Feedback](https://arxiv.org/pdf/2204.05862v1)** (2022): The study trains preference models and PPO policies for helpfulness and harmlessness, including an iterated online mode refreshed with new human comparisons.
- **[Learning to summarize from human feedback](https://arxiv.org/pdf/2009.01325v3)** (2020): The work trains a reward model on offline human comparisons of generated summaries and then optimizes a summarization policy with PPO and a KL penalty.
- **[Fine-Tuning Language Models from Human Preferences](https://arxiv.org/pdf/1909.08593v2)** (2019): This early language-model RLHF pipeline collects comparisons over model samples, trains a reward model, and performs PPO while periodically refreshing preference data.
- **[Proximal Policy Optimization Algorithms](https://arxiv.org/pdf/1707.06347v2)** (2017): PPO alternates current-policy environment sampling with multiple minibatch epochs on a clipped importance-ratio surrogate objective.

### 04. Rewards, verifiers, and credit assignment <sub>4 papers</sub>

Learned reward models, executable checks, process supervision, rubric judges, and outcome rewards.

- **[DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning](https://arxiv.org/pdf/2501.12948v1)** (2025): Large-scale GRPO-based reasoning post-training using rule-based accuracy and formatting rewards, including executable checks for code.
- **[MATH-SHEPHERD: Verify and Reinforce LLMs Step-by-step without Human Annotations](https://arxiv.org/pdf/2312.08935v2)** (2023): Automated process-label construction from continuation outcomes, used for step-level verification and step-by-step PPO on math reasoning.
- **[Let's Verify Step by Step](https://arxiv.org/pdf/2305.20050v1)** (2023): Direct comparison of human process supervision and automatically checkable outcome supervision for mathematical reward models.
- **[Training Verifiers to Solve Math Word Problems](https://arxiv.org/pdf/2110.14168v2)** (2021): Outcome-supervised verifier training for ranking sampled GSM8K solutions, including token-level value prediction from final-answer correctness.

### 05. Agentic and interactive learning <sub>6 papers</sub>

Tools, multi-turn environments, software engineering agents, collaboration, and long-horizon action.

- **[RAGEN: Understanding Self-Evolution in LLM Agents via Multi-Turn Reinforcement Learning](https://arxiv.org/pdf/2504.20073v1)** (2025): Multi-turn agent reinforcement learning over stochastic and deterministic simulated environments with trajectory-level reward and stabilization. [code](https://github.com/RAGEN-AI/RAGEN)
- **[MAPoRL: Multi-Agent Post-Co-Training for Collaborative Large Language Models with Reinforcement Learning](https://arxiv.org/pdf/2502.18439v1)** (2025): Multi-agent post-training that rewards both answer correctness and corrective, persuasive discussion during multi-turn collaboration.
- **[SWE-RL: Advancing LLM Reasoning via Reinforcement Learning on Open Software Evolution](https://arxiv.org/pdf/2502.18449v1)** (2025): GRPO post-training on software evolution examples using format penalties and oracle-patch sequence similarity as programmatic outcome rewards. [code](https://github.com/facebookresearch/swe-rl)
- **[AgentTuning: Enabling Generalized Agent Abilities for LLMs](https://arxiv.org/pdf/2310.12823v2)** (2023): Hybrid supervised fine-tuning on filtered multi-environment interaction trajectories and general-domain dialogue instructions.
- **[ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs](https://arxiv.org/pdf/2307.16789v2)** (2023): Tool instruction tuning from multi-round reasoning paths with real API calls, depth-first search trajectory generation, and automated evaluation. [code](https://github.com/OpenBMB/ToolBench)
- **[Toolformer: Language Models Can Teach Themselves to Use Tools](https://arxiv.org/pdf/2302.04761v1)** (2023): Self-supervised tool-use post-training that samples API calls, filters them by future-token loss reduction, and fine-tunes on retained calls.

### 06. Multimodal and embodied learning <sub>7 papers</sub>

Vision-language alignment, robotics, action policies, sensors, and multimodal feedback.

- **[Vision-R1: Incentivizing Reasoning Capability in Multimodal Large Language Models](https://arxiv.org/pdf/2503.06749v1)** (2025): Multimodal reasoning post-training with cold-start visual chain-of-thought data, GRPO, binary format-and-result rewards, and staged length control.
- **[OpenVLA: An Open-Source Vision-Language-Action Model](https://arxiv.org/pdf/2406.09246v1)** (2024): Open 7B vision-language-action policy trained on 970,000 real-world robot demonstrations with low-rank downstream adaptation support. [code](https://github.com/openvla/openvla)
- **[RLAIF-V: Aligning MLLMs through Open-Source AI Feedback for Super GPT-4V Trustworthiness](https://arxiv.org/pdf/2405.17220v1)** (2024): Iterative multimodal preference alignment using open-source model feedback on atomic visual claims and refreshed DPO comparison pairs. [code](https://github.com/RLHF-V/RLAIF-V)
- **[Octo: An Open-Source Generalist Robot Policy](https://arxiv.org/pdf/2405.12213v2)** (2024): Generalist robot policy trained on 800,000 demonstrations and designed for downstream fine-tuning across sensors, action spaces, and embodiments. [code](https://github.com/octo-models/octo)
- **[RLHF-V: Towards Trustworthy MLLMs via Behavior Alignment from Fine-grained Correctional Human Feedback](https://arxiv.org/pdf/2312.00849v1)** (2023): Multimodal preference post-training from human segment-level hallucination corrections using dense direct preference optimization. [code](https://github.com/RLHF-V/RLHF-V)
- **[RT-2: Vision-Language-Action Models Transfer Web Knowledge to Robotic Control](https://arxiv.org/pdf/2307.15818v1)** (2023): Vision-language-action co-fine-tuning that represents robot actions as text tokens and mixes robot trajectories with web vision-language tasks.
- **[Visual Instruction Tuning](https://arxiv.org/pdf/2304.08485v2)** (2023): Two-stage visual instruction tuning that aligns a frozen vision encoder to an LLM and then fine-tunes on synthetic image-language instructions. [code](https://github.com/haotian-liu/LLaVA)

### 07. Test-time scaling and adaptive computation <sub>open lane</sub>

Search, sampling, reflection, verification, and adaptive inference compute.

> **Corpus lane open.** The taxonomy includes this area, but no record in the working set has completed source integration yet. [Contributions are welcome](CONTRIBUTING.md).

### 08. Consolidation and capability preservation <sub>open lane</sub>

Distillation, model merging, replay, regularization, and forgetting mitigation.

> **Corpus lane open.** The taxonomy includes this area, but no record in the working set has completed source integration yet. [Contributions are welcome](CONTRIBUTING.md).

### 09. Safety and reliability <sub>open lane</sub>

Alignment, specification gaming, monitoring, robustness, and control.

> **Corpus lane open.** The taxonomy includes this area, but no record in the working set has completed source integration yet. [Contributions are welcome](CONTRIBUTING.md).

### 10. Systems and infrastructure <sub>7 papers</sub>

Rollout engines, distributed RL training, orchestration, serving, quantization, and efficiency.

- **[AReaL: A Large-Scale Asynchronous Reinforcement Learning System for Language Reasoning](https://arxiv.org/pdf/2505.24298v5)** (2025): Fully asynchronous reasoning RL system decoupling interruptible rollout workers from PPO trainers, with staleness control and a decoupled objective for stale data. [code](https://github.com/inclusionAI/AReaL)
- **[HybridFlow: A Flexible and Efficient RLHF Framework](https://arxiv.org/pdf/2409.19256v2)** (2024): Hybrid single-controller and multi-controller RLHF training framework with hierarchical APIs, 3D-HybridEngine actor resharding, and automatic device mapping. [code](https://github.com/volcengine/verl)
- **[OpenRLHF: An Easy-to-use, Scalable and High-performance RLHF Framework](https://arxiv.org/pdf/2405.11143v6)** (2024): Ray-scheduled open-source RLHF and RLVR training framework pairing vLLM rollout engines with DeepSpeed ZeRO training engines across disaggregated GPU roles. [code](https://github.com/OpenRLHF/OpenRLHF)
- **[SGLang: Efficient Execution of Structured Language Model Programs](https://arxiv.org/pdf/2312.07104v2)** (2023): Structured language-model program runtime with RadixAttention radix-tree KV cache reuse, cache-aware scheduling, and compressed finite state machines for constrained decoding. [code](https://github.com/sgl-project/sglang)
- **[Efficient Memory Management for Large Language Model Serving with PagedAttention](https://arxiv.org/pdf/2309.06180v1)** (2023): PagedAttention block-based KV cache management in the vLLM serving engine, delivering near-zero cache waste and prefix sharing for high-throughput LLM generation. [code](https://github.com/vllm-project/vllm)
- **[DeepSpeed-Chat: Easy, Fast and Affordable RLHF Training of ChatGPT-like Models at All Scales](https://arxiv.org/pdf/2308.01320v1)** (2023): InstructGPT-style three-step RLHF training system whose Hybrid Engine switches the actor between tensor-parallel generation and ZeRO-sharded training modes. [code](https://github.com/microsoft/DeepSpeedExamples)
- **[AWQ: Activation-aware Weight Quantization for On-Device LLM Compression and Acceleration](https://arxiv.org/pdf/2306.00978v6)** (2023): Activation-aware weight-only quantization that protects salient channels through per-channel scaling instead of mixed precision, paired with the TinyChat on-device runtime. [code](https://github.com/mit-han-lab/llm-awq)

## Frameworks and systems

These repositories are attached to the working systems records, not scraped from a popularity leaderboard.

- **[AReaL](https://github.com/inclusionAI/AReaL)**: implementation associated with [AReaL: A Large-Scale Asynchronous Reinforcement Learning System for Language Reasoning](https://arxiv.org/pdf/2505.24298v5).
- **[DeepSpeedExamples](https://github.com/microsoft/DeepSpeedExamples)**: implementation associated with [DeepSpeed-Chat: Easy, Fast and Affordable RLHF Training of ChatGPT-like Models at All Scales](https://arxiv.org/pdf/2308.01320v1).
- **[llm-awq](https://github.com/mit-han-lab/llm-awq)**: implementation associated with [AWQ: Activation-aware Weight Quantization for On-Device LLM Compression and Acceleration](https://arxiv.org/pdf/2306.00978v6).
- **[OpenRLHF](https://github.com/OpenRLHF/OpenRLHF)**: implementation associated with [OpenRLHF: An Easy-to-use, Scalable and High-performance RLHF Framework](https://arxiv.org/pdf/2405.11143v6).
- **[sglang](https://github.com/sgl-project/sglang)**: implementation associated with [SGLang: Efficient Execution of Structured Language Model Programs](https://arxiv.org/pdf/2312.07104v2).
- **[vllm](https://github.com/vllm-project/vllm)**: implementation associated with [Efficient Memory Management for Large Language Model Serving with PagedAttention](https://arxiv.org/pdf/2309.06180v1).
- **[verl](https://github.com/volcengine/verl)**: implementation associated with [HybridFlow: A Flexible and Efficient RLHF Framework](https://arxiv.org/pdf/2409.19256v2).

### Open implementations tied to task and model records

- **[swe-rl](https://github.com/facebookresearch/swe-rl)**: implementation associated with [SWE-RL: Advancing LLM Reasoning via Reinforcement Learning on Open Software Evolution](https://arxiv.org/pdf/2502.18449v1).
- **[LLaVA](https://github.com/haotian-liu/LLaVA)**: implementation associated with [Visual Instruction Tuning](https://arxiv.org/pdf/2304.08485v2).
- **[LongMab-PO](https://github.com/NEUIR/LongMab-PO)**: implementation associated with [Chunks as Arms: Multi-Armed Bandit-Guided Sampling for Long-Context LLM Preference Optimization](https://arxiv.org/pdf/2508.13993v2).
- **[ToolMaster](https://github.com/NEUIR/ToolMaster)**: implementation associated with [Teaching LLMs to Learn Tool Trialing and Execution through Environment Interaction](https://arxiv.org/pdf/2601.12762v1).
- **[octo](https://github.com/octo-models/octo)**: implementation associated with [Octo: An Open-Source Generalist Robot Policy](https://arxiv.org/pdf/2405.12213v2).
- **[ToolBench](https://github.com/OpenBMB/ToolBench)**: implementation associated with [ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs](https://arxiv.org/pdf/2307.16789v2).
- **[openvla](https://github.com/openvla/openvla)**: implementation associated with [OpenVLA: An Open-Source Vision-Language-Action Model](https://arxiv.org/pdf/2406.09246v1).
- **[RAGEN](https://github.com/RAGEN-AI/RAGEN)**: implementation associated with [RAGEN: Understanding Self-Evolution in LLM Agents via Multi-Turn Reinforcement Learning](https://arxiv.org/pdf/2504.20073v1).
- **[RLAIF-V](https://github.com/RLHF-V/RLAIF-V)**: implementation associated with [RLAIF-V: Aligning MLLMs through Open-Source AI Feedback for Super GPT-4V Trustworthiness](https://arxiv.org/pdf/2405.17220v1).
- **[RLHF-V](https://github.com/RLHF-V/RLHF-V)**: implementation associated with [RLHF-V: Towards Trustworthy MLLMs via Behavior Alignment from Fine-grained Correctional Human Feedback](https://arxiv.org/pdf/2312.00849v1).

## Agent environments and evaluation artifacts

The canonical standalone environment and benchmark census is still being built. These current records expose concrete interactive tasks, datasets, or evaluation artifacts without pretending the inventory is complete:

- **[RAGEN: Understanding Self-Evolution in LLM Agents via Multi-Turn Reinforcement Learning](https://arxiv.org/pdf/2504.20073v1)** (2025): Multi-turn agent reinforcement learning over stochastic and deterministic simulated environments with trajectory-level reward and stabilization. [code](https://github.com/RAGEN-AI/RAGEN)
- **[SWE-RL: Advancing LLM Reasoning via Reinforcement Learning on Open Software Evolution](https://arxiv.org/pdf/2502.18449v1)** (2025): GRPO post-training on software evolution examples using format penalties and oracle-patch sequence similarity as programmatic outcome rewards. [code](https://github.com/facebookresearch/swe-rl)
- **[RLAIF-V: Aligning MLLMs through Open-Source AI Feedback for Super GPT-4V Trustworthiness](https://arxiv.org/pdf/2405.17220v1)** (2024): Iterative multimodal preference alignment using open-source model feedback on atomic visual claims and refreshed DPO comparison pairs. [code](https://github.com/RLHF-V/RLAIF-V)
- **[RLHF-V: Towards Trustworthy MLLMs via Behavior Alignment from Fine-grained Correctional Human Feedback](https://arxiv.org/pdf/2312.00849v1)** (2023): Multimodal preference post-training from human segment-level hallucination corrections using dense direct preference optimization. [code](https://github.com/RLHF-V/RLHF-V)
- **[ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs](https://arxiv.org/pdf/2307.16789v2)** (2023): Tool instruction tuning from multi-round reasoning paths with real API calls, depth-first search trajectory generation, and automated evaluation. [code](https://github.com/OpenBMB/ToolBench)

## Model recipes and organizations

The [July 2026 ecosystem atlas](ecosystem/README.md) separates three questions that are often collapsed:

1. Are weights downloadable?
2. Is a model available through an API?
3. Does the cited post-training recipe apply directly to the current model, or only to an earlier lineage?

The canonical 11-lab snapshot lives in [`ecosystem/data/labs.json`](ecosystem/data/labs.json). It contains first-party source URLs for current access claims, `direct` or `lineage` recipe scopes, and explicit `not_disclosed` evidence where a current recipe was not located. Rankings and benchmark scores are deliberately excluded from model identity.

## Data, evidence, and maintenance

The Markdown list is the browseable layer. Structured records remain the audit layer.

- [Post-training taxonomy](data/taxonomy.yaml)
- [Paper records](data/papers/)
- [Source records](data/sources/)
- [Evidence policy](docs/methodology/evidence-policy.md)
- [Search and screening](docs/methodology/search-and-screening.md)
- [Scoring rubrics](docs/methodology/scoring-rubrics.md)
- [Review process](docs/governance/review-process.md)
- [Maintenance cadence](docs/governance/maintenance-cadence.md)
- [Current status and known limitations](status.md)

Regenerate and verify the public surfaces:

```sh
npm ci
node ecosystem/render.mjs --check
node scripts/render-awesome-readme.mjs --check
node --test tests/ecosystem-map.test.mjs
npm test
npm run validate
git diff --check
```

## Contributing

Contributions are welcome for papers, models, organizations, frameworks, datasets, environments, benchmarks, corrections, and missing evidence. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

A useful contribution includes a stable source URL, the resource's role in post-training, and enough detail to place it in the taxonomy. Stronger evidence and corrections are more valuable than raw link volume.

## Citation and licenses

Use [`CITATION.cff`](CITATION.cff) for repository citation metadata.

This project is an independent continuation inspired by the public utility of [mbzuai-oryx/Awesome-LLM-Post-training](https://github.com/mbzuai-oryx/Awesome-LLM-Post-training). The original survey, **[LLM Post-Training: A Deep Dive into Reasoning Large Language Models](https://arxiv.org/abs/2502.21321)**, remains a historical foundation for the field.

Content, curated data, documentation, and diagrams use [CC BY 4.0](LICENSE). Code, tests, schemas, and automation use [Apache 2.0](LICENSE-CODE). Linked papers, company names, product names, logos, and third-party artifacts remain the property of their respective owners.
