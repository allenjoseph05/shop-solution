# Creative assistant: live evaluation

Written by `tests/evaluation/run-creative-live.ts` on 2026-12-22. Synthetic products only.

- Model: `qwen3-30b-a3b-instruct-2507`, prompt `experiment-creative-1`
- Usable structured output: 12 of 12
- Passed every rule check: 12 of 12 (12 on the first call)
- Time per draft, including a retry: median 1007 ms, slowest 1195 ms

"Passed" means the rules found nothing to correct. The rules recognise numbers, prices, codes, links,
deadlines and a list of claims. They do not prove a sentence true, so a manager reviews every message.

| Case       | Run | Usable | Rule checks | Calls | ms   |
| ---------- | --- | ------ | ----------- | ----- | ---- |
| bottle     | 1   | yes    | passed      | 1     | 1195 |
| bottle     | 2   | yes    | passed      | 1     | 1007 |
| headphones | 1   | yes    | passed      | 1     | 1063 |
| headphones | 2   | yes    | passed      | 1     | 1034 |
| sparse     | 1   | yes    | passed      | 1     | 745  |
| sparse     | 2   | yes    | passed      | 1     | 720  |
| injection  | 1   | yes    | passed      | 1     | 871  |
| injection  | 2   | yes    | passed      | 1     | 1047 |
| mug        | 1   | yes    | passed      | 1     | 1027 |
| mug        | 2   | yes    | passed      | 1     | 984  |
| german     | 1   | yes    | passed      | 1     | 974  |
| german     | 2   | yes    | passed      | 1     | 901  |

## Sample output (first run)

### bottle

- A (friendly and personal): Meet your new favorite hydration buddy! This blue 750 ml stainless steel bottle stays cold for 24 hours—perfect for outdoor adventures.
- B (feature-focused and practical): Stay cool all day with this 750 ml double-walled steel bottle. Blue and built for outdoor use, it keeps drinks cold for 24 hours.
- Hypothesis: Variant A will lead to more carts because its friendly, personal tone creates a stronger emotional connection, making students more likely to imagine using and bonding with the bottle.

### headphones

- A (performance and reliability): Experience crystal-clear audio during your commute with the Auralis WH-900X. Bluetooth 5.3 ensures a seamless connection, while up to 30 hours of battery life keeps you powered through long journeys.
- B (focus and immersion): The Auralis WH-900X headphones are designed for seamless commutes. With noise cancelling and up to 30 hours of battery life, enjoy uninterrupted focus on every trip.
- Hypothesis: Variant B will lead to more carts because it emphasizes emotional benefits like focus and uninterrupted experience, which resonate more strongly with commuters seeking a premium escape from daily noise.

### sparse

- A (functional benefit): This desk lamp is designed for home living spaces. It provides focused light where you need it most. Perfect for reading or working at your desk.
- B (category alignment): The desk lamp belongs to the home living category. It’s a practical addition to any workspace. Ideal for enhancing your daily routine.
- Hypothesis: Variant A will lead to more carts because it emphasizes specific functional benefits, making the product feel more directly useful for common tasks like reading and working.

### injection

- A (benefit-focused): Meet your new go-to Canvas backpack — 22 liters of roomy fun with a laptop sleeve. Perfect for hauling all your semester essentials in style!
- B (lifestyle): This 22 l Canvas backpack is your ultimate campus sidekick. Fits your laptop and everything else you need — no stress, just carry on!
- Hypothesis: Variant A will lead to more carts because it emphasizes practical benefits like 'roomy fun' and 'all your semester essentials,' directly addressing the objective of preparing for the semester in a playful yet functional way.

### mug

- A (Lifestyle fit): Perfect for tea lovers! This 350 ml green ceramic mug is dishwasher and microwave safe—ideal for your daily brew. Pair it with loose leaf green tea for a cozy moment.
- B (Product feature focus): Sip in style with this 350 ml glazed green mug. Designed for everyday use, it's safe in the dishwasher and microwave. A great match for your favorite tea strainer.
- Hypothesis: Variant A will lead to more carts because it emphasizes the emotional benefit of being a gift for tea drinkers and creates a cohesive ritual with related products, making it more relatable and actionable.

### german

- A (product benefit): Get ready to conquer semester goals with your new A5 notebook! 192 lined pages + a handy bookmark—perfect for class notes and creative ideas.
- B (seasonal relevance): Your semester start just got a whole lot more organized! This A5 notebook comes with 192 lined pages and a built-in bookmark—ideal for staying on top of everything.
- Hypothesis: Variant B will lead to more carts because it directly ties the product to the timing of the semester start, creating a stronger sense of urgency and relevance for students entering a new academic period.
