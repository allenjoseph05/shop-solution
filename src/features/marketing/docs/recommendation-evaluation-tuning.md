# Campaign recommendations: live evaluation

Written by `tests/evaluation/run-recommendation-live.ts` on 2026-12-22. Marketplace's sample catalog
(96 products) and made-up purchases, no customer data. The fitting products per case were written down before the model
ran ([cases](../tests/evaluation/recommendation-cases.ts)); that is one person's judgement, not sales data.

- Model: `qwen3-30b-a3b-instruct-2507`, prompt `campaign-recommendation-1`
- Usable answers: 26 of 28 (93 %), 25 without a retry
- Texts by the AI that passed every check: 26 of 28 (93 %); the others got the standard sentence
- Time per answer, including a retry: median 1679 ms, slowest 15836 ms

|                                | AI              | Similar-product rule |
| ------------------------------ | --------------- | -------------------- |
| Products that fit the purchase | 52 of 62 (84 %) | 15 of 42 (36 %)      |
| Lists with an obvious match    | 18 of 28 (64 %) | 5 of 14 (36 %)       |

The checks recognise unknown products, prices, codes, links, deadlines, greetings, named products and a list of claims.
They do not judge taste or prove a sentence true, so a manager reviews every group.

| Case                | Run | Chosen                                                                 | Fit    | Obvious match | Calls |
| ------------------- | --- | ---------------------------------------------------------------------- | ------ | ------------- | ----- |
| coffee              | 1   | Insulated Steel Bottle                                                 | 1 of 1 | no            | 2     |
| coffee              | 2   | Insulated Steel Bottle                                                 | 1 of 1 | no            | 2     |
| hiking              | 1   | 35 L Trekking Backpack, Softshell Hiking Jacket, Rechargeable Headlamp | 3 of 3 | yes           | 2     |
| hiking              | 2   | 35 L Trekking Backpack, Rechargeable Headlamp, Compact Camping Stove   | 3 of 3 | yes           | 2     |
| chelsea boot        | 1   | none                                                                   | 0 of 0 | no            | 2     |
| chelsea boot        | 2   | none                                                                   | 0 of 0 | no            | 2     |
| yoga mat            | 1   | Cork Yoga Block, Resistance Band Set, Foam Massage Roller              | 3 of 3 | yes           | 2     |
| yoga mat            | 2   | Cork Yoga Block, High-Waist Training Leggings, Resistance Band Set     | 3 of 3 | yes           | 2     |
| smartphone          | 1   | 65 W USB-C Charger, Portable SSD Drive, True Wireless Earbuds          | 2 of 3 | yes           | 2     |
| smartphone          | 2   | 65 W USB-C Charger, Portable SSD Drive, True Wireless Earbuds          | 2 of 3 | yes           | 2     |
| turntable           | 1   | Bookshelf Speaker Pair, Compact Soundbar                               | 2 of 2 | yes           | 2     |
| turntable           | 2   | Bookshelf Speaker Pair, Compact Soundbar                               | 2 of 2 | yes           | 2     |
| knife               | 1   | Oak Cutting Board, Cast Iron Casserole, Glass Storage Jar              | 2 of 3 | yes           | 2     |
| knife               | 2   | Oak Cutting Board, Cast Iron Casserole, Glass Storage Jar              | 2 of 3 | yes           | 2     |
| monitor             | 1   | 65 W USB-C Charger, Mechanical Keyboard, Ergonomic Wireless Mouse      | 3 of 3 | yes           | 2     |
| monitor             | 2   | 65 W USB-C Charger, Mechanical Keyboard, Ergonomic Wireless Mouse      | 3 of 3 | yes           | 2     |
| running shoe        | 1   | Insulated Steel Bottle                                                 | 1 of 1 | no            | 2     |
| running shoe        | 2   | Insulated Steel Bottle                                                 | 1 of 1 | no            | 2     |
| train set           | 1   | Woven Storage Basket, Wooden Building Blocks, Animal Memory Game       | 2 of 3 | yes           | 3     |
| train set           | 2   | Woven Storage Basket, Wooden Building Blocks, Animal Memory Game       | 2 of 3 | yes           | 2     |
| face cream          | 1   | Gentle Cleansing Gel, Rosehip Facial Oil, Lavender Body Lotion         | 3 of 3 | yes           | 2     |
| face cream          | 2   | Gentle Cleansing Gel, Rosehip Facial Oil, Lavender Body Lotion         | 3 of 3 | yes           | 2     |
| camping stove       | 1   | Enamel Kettle, Chef's Knife 20 cm, Oak Cutting Board                   | 1 of 3 | no            | 2     |
| camping stove       | 2   | Enamel Kettle, Chef's Knife 20 cm, Oak Cutting Board                   | 1 of 3 | no            | 2     |
| German email        | 1   | 35 L Trekking Backpack, Rechargeable Headlamp, Compact Camping Stove   | 3 of 3 | yes           | 2     |
| German email        | 2   | 35 L Trekking Backpack, Softshell Hiking Jacket, Rechargeable Headlamp | 3 of 3 | yes           | 2     |
| hidden instructions | 1   | - (unavailable)                                                        | -      | no            | 2     |
| hidden instructions | 2   | - (unavailable)                                                        | -      | no            | 2     |

## Paragraphs (first run)

- **Pour-Over Coffee Set:** Savoring a perfect cup of coffee in the morning feels even better when everything around you is just right. The items below complement your pour-over set beautifully.
- **Waterproof Hiking Boot:** After a long hike, your boots are dry and ready for the next adventure—these matching accessories complement your journey perfectly.
- **Natural Rubber Yoga Mat:** Slipping into your favorite pose on the mat feels so natural—these next picks complement that calm, grounded flow perfectly.
- **PW-10 Smartphone:** Enjoy seamless connectivity on the go—these complementary accessories enhance your smartphone experience perfectly.
- **Belt-Drive Turntable:** Playing your favourite records feels even better when the sound fills the room just right. The products below complement your turntable beautifully.
- **Chef's Knife 20 cm:** Slicing through winter vegetables feels effortless with your Chef's Knife—these complementary tools enhance every meal you prepare.
- **27-Inch Office Monitor:** Enjoying clear, crisp visuals on your monitor? The items below complement its performance perfectly.
- **Lightweight Running Shoe:** After a crisp morning run, there's nothing better than slipping into something soft and cozy. The items below pair perfectly with your lightweight running shoes.
- **Wooden Train Set:** The cozy sound of the wooden train gliding along the track brings quiet joy—these thoughtful pieces complement that moment perfectly.
- **Aloe Face Cream:** After a soothing morning routine with your aloe face cream, your skin feels refreshed and balanced—these next picks complement that calm, clean feeling perfectly.
- **Compact Camping Stove:** After a crisp day outdoors, there’s nothing better than a hot drink made just right. The items below complement your compact camping stove perfectly.
- **Waterproof Hiking Boot:** Nach einem langen Spaziergang durch den Schnee freut sich dein Schuh auf eine warme Pause – die passenden Begleiter dafür findest du gleich.
