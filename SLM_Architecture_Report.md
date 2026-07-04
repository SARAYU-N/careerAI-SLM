# Using Small Language Models in CareerAI


CareerAI is an AI-powered workforce intelligence platform built for resume analysis, mock interviews, skill assessments, and personalized learning. The platform processes sensitive employee data — resumes, interview transcripts, and performance evaluations — which makes data privacy a non-negotiable requirement.

Rather than routing all AI tasks through expensive cloud APIs, we adopted a hybrid approach: lightweight language models run locally on the server via Ollama for privacy-critical and high-volume tasks, while Google Gemini handles the smaller number of tasks that require deeper reasoning. Around 80% of all AI calls in the system are processed locally at zero cost, with no employee data ever leaving the server.


---


# Why Small Language Models

Small Language Models (SLMs) are models with under 3 billion parameters. They run on standard hardware without a GPU and handle well-scoped tasks — skill extraction, question generation, structured data output — with quality close to their larger counterparts. The tradeoff is they lack the nuanced judgment needed for tasks like scoring interview answers, which is where we bring in a cloud model.

We serve all local models through Ollama, which exposes a standard API. Our backend doesn't distinguish between a local and cloud call — the AI Gateway routes each request to the right model based on the task type, and handles fallbacks automatically if a model is unavailable.


---


# Why Optimised Small Variants

A natural question is why we didn't use larger, more capable models like Qwen 2.5 7B or Gemma 3 4B. The answer is purely practical: our deployment target is a standard development machine running an Intel CPU with 16 GB RAM, no dedicated GPU. The entire application stack — MongoDB, FastAPI backend, React frontend, and Ollama — needs to share those resources.

A 7B parameter model requires roughly 4-5 GB of RAM just to load, and on CPU-only inference it takes 15-30 seconds per response. That's unusable for a web application where users expect answers in a few seconds. An 8B model like Qwen 3 (which we have installed at 5.2 GB) would monopolise memory and make the rest of the system sluggish.

By choosing the smallest variants that still produce acceptable output quality for each task — 0.5B for structured extraction, 1B for question generation, 1.5B for agent reasoning — we keep the total model footprint under 2.2 GB and response times under 6 seconds even on CPU. This is the optimisation tradeoff at the heart of the project: we sacrificed some model capability to stay within hardware constraints, and compensated by routing the tasks that genuinely need stronger reasoning to Gemini in the cloud.

The latency profile across our model stack on CPU-only hardware:

    Qwen 2.5 (0.5B)    1-3 seconds per response     Handles 5-10 batch calls comfortably
    Qwen 2.5 (1.5B)    3-6 seconds per response     Acceptable for conversational agent turns
    Gemma 3 (1B)        2-4 seconds per response     Fast enough for real-time interview flow
    Gemini Flash        1-2 seconds (network RTT)    Cloud latency, no local compute cost
    Qwen 3 (8B)         15-30 seconds per response   Too slow for production — kept for testing only

For comparison, running Qwen 2.5 7B on the same hardware produces responses in 20-25 seconds and consumes over 4 GB of RAM, making it impractical when MongoDB and the application server also need memory. The 0.5B variant achieves roughly 85-90% of the output quality on structured tasks at 10x the speed and one-tenth the memory footprint — a tradeoff that makes sense for our scale.


---


# Model Selection and Rationale

**Qwen 2.5 by Alibaba Cloud — 0.5B (397 MB) and 1.5B (986 MB)**

Qwen handles every task that requires structured, machine-parseable output. It was chosen primarily for its native JSON mode — when asked to respond in JSON, it produces clean output without conversational preamble or markdown formatting, which is critical when parsing AI responses programmatically across hundreds of requests per day.

The 0.5B variant processes resume learning plans and JD skill extraction. Each resume analysis can trigger 5-10 learning plan generations in batch, and at 500 million parameters the model handles these in 1-3 seconds each on CPU. The 1.5B variant powers the AI Assistant (HR Copilot), where multi-turn reasoning and tool-calling decisions require slightly more capacity to maintain coherence across conversation turns.

Tasks: Learning roadmap generation, job description skill extraction, JD benchmarking, AI Agent conversations, streaming chat responses.

**Gemma 3 by Google DeepMind — 1B (815 MB)**

Gemma generates interview questions. The choice was driven by output quality — in our testing, Gemma produced more natural, interviewer-like phrasing compared to other models at this size. Given a topic like "database optimization," Gemma generates scenario-based questions that sound like a real interviewer rather than textbook prompts.

The model runs at temperature 0.7, which provides enough variation that repeated interview sessions feel distinct without questions drifting off-topic. Our interview system cycles through six stages (introduction, resume discussion, technical, scenario, behavioral, wrap-up), and Gemma adapts its question style to each stage reliably.

Tasks: Stage-aware interview question generation, difficulty adaptation based on candidate confidence, resume-informed questioning.

**Gemini 1.5 Flash by Google — Cloud API**

Gemini is reserved for evaluation and judgment tasks where small models fall short. Scoring a candidate's answer across four dimensions (correctness, completeness, technical depth, clarity) requires nuanced understanding that 1B models can't deliver consistently. Gemini also generates context-aware follow-up questions and writes narrative performance summaries for interview reports.

It additionally serves as the universal fallback — if any local model is unavailable, requests route to Gemini automatically. The one exception: resume data tasks are privacy-locked and never fall back to the cloud; they use template-based responses instead.

Tasks: Answer evaluation and scoring, follow-up question generation, interview report narratives, resume summarization, fallback for all local model failures.


---


# Request Routing

All AI calls pass through a centralized AI Gateway that routes by task type:

    Resume/JD tasks (learning plans, skill extraction)  -->  Qwen 0.5B (local)
    Interview question generation                       -->  Gemma 1B (local)
    Answer evaluation, follow-ups, summaries            -->  Gemini Flash (cloud)
    AI Agent conversations                              -->  Qwen 1.5B (local)

    Fallback: Local failure --> Gemini (except privacy-tagged resume tasks --> templates)

Every call is logged with provider, latency, and token cost for monitoring.


---


# Why This Architecture Works

    Privacy       Resume and employee data never leaves the server. Only interview
                  Q&A pairs (no PII) reach the cloud for evaluation.

    Cost          80%+ of AI calls are local and free. Cloud costs are limited to
                  evaluation tasks — the smallest slice of total volume.

    Performance   Local models respond in 1-4 seconds on CPU. No cold starts after
                  the initial Ollama warmup at server boot.

    Quality       Each model handles the task type it excels at — structured output
                  (Qwen), creative phrasing (Gemma), nuanced judgment (Gemini).

    Reliability   Automatic fallback chain ensures no feature breaks if a single
                  model goes down. Template-based last resort for privacy tasks.

    Hardware      Total local footprint is ~2.2 GB RAM across three models.
                  Runs on a standard development machine, no GPU required.


---


# SLM vs LLM — What We Observed

Before committing to SLMs, we needed to understand where they hold up against a full cloud LLM and where they fall short. We ran the same tasks through both our local models and Gemini, and the findings shaped the final architecture.

For skill extraction from job descriptions, Qwen 2.5 (0.5B) performed on par with Gemini. Given a JD for a "Senior Backend Engineer" listing Python, FastAPI, PostgreSQL, and Docker as requirements, both models extracted the same core skills reliably. Qwen returned clean JSON with the correct field structure on every attempt. The quality gap on this task was negligible — structured extraction from explicit text is a pattern-matching problem, and a 500M model handles it comfortably. Where Qwen fell behind was on ambiguous JDs where skills were implied rather than listed directly. A JD that mentions "building event-driven architectures" without naming Kafka or RabbitMQ — Gemini would infer the relevant technologies, Qwen sometimes wouldn't. For our use case, this was acceptable since most corporate JDs are explicit about requirements.

For learning plan generation, the comparison was more nuanced. Both models produced roadmaps with the correct structure — skill name, recommendation, steps, time estimates, and career impact. Gemini's recommendations tended to be more detailed and contextually aware, often referencing how a skill connects to industry trends. Qwen's recommendations were more formulaic but functionally correct — "Learn the basics through official documentation, build a practice project, earn a certification, apply in production." For an automated learning path generator, this level of output is perfectly usable, and the speed advantage (1-3 seconds local vs 1-2 seconds cloud plus API cost) made it the clear choice for batch processing.

Interview question generation is where the difference between models became most visible. We tested Gemma (1B) against Gemini for generating stage-appropriate interview questions. Both produced relevant, on-topic questions. But Gemma's questions felt more conversational and varied — closer to how a human interviewer phrases things. Gemini's questions were technically precise but occasionally read like exam prompts rather than interview dialogue. This was the one area where the SLM actually outperformed the cloud model for our specific use case, likely because the creative generation task at low complexity plays to the SLM's strength when the temperature is set appropriately (0.7).

Answer evaluation is where SLMs clearly cannot compete. We tested scoring interview answers with Qwen and Gemma before settling on Gemini, and the results confirmed what we expected. When a candidate gives a technically correct but shallow answer — say, explaining database indexing without mentioning when indexes hurt performance — the small models would score it highly because the right keywords were present. Gemini was consistently better at detecting missing depth, identifying surface-level responses, and providing actionable feedback. This task requires genuine comprehension of technical nuance, not pattern matching, and that's where parameter count matters. We kept evaluation on Gemini without hesitation.

Follow-up question generation showed a similar gap. Generating a follow-up requires understanding why the previous answer was incomplete and formulating a question that probes the specific gap. Small models would often generate a related but generic follow-up rather than one that targets the weakness in the answer. Gemini produced follow-ups that felt like a real interviewer pushing the candidate to go deeper on exactly the point they glossed over.

The practical summary: on well-defined, structured tasks (extraction, generation with templates, creative phrasing within constraints), SLMs match or approach cloud model quality at a fraction of the cost and latency. On tasks requiring judgment, contextual reasoning, or nuanced evaluation, cloud models remain noticeably ahead. Our architecture reflects exactly this boundary — local models for the first category, cloud for the second.

We have benchmark scripts in the codebase (backend/scripts/qwen_benchmark.py and backend/run_benchmark.py) that automate this comparison across skill extraction, learning plan generation, and question generation, measuring JSON validity rate, field completeness, and content quality on a 0-1 scale. These can be re-run at any time to validate performance after model updates or version changes.


---


# Conclusion

The decision to use SLMs was not about avoiding cloud AI. It was about using the right size model for each job. A 500-million parameter model handles structured extraction and template generation as well as a model with 100x more parameters. But it cannot reliably score the nuance of a candidate's technical answer. By matching model capability to task complexity, we get the quality we need while keeping data private, costs low, and the system fast. The hybrid local-plus-cloud architecture gives us the best of both approaches without locking us into either one.
