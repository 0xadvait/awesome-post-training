# The LLM post-training lifecycle

Snapshot: 2026-07-13

Status: schematic

This schematic presents post-training as a continuously observed lifecycle rather than a single optimization step. Data and trajectory construction feeds feedback collection. Feedback is converted into rewards, verification, and credit assignment. Those signals drive policy optimization. The resulting policy is evaluated for capability, safety, and reliability before deployment. Deployment and monitoring produce observations that feed the next round of data and trajectory construction. The diagram is conceptual and makes no empirical claim about a particular model or organization.
