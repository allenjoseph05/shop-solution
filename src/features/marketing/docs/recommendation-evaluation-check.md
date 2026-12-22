# Campaign recommendations: live evaluation

Written by `tests/evaluation/run-recommendation-live.ts` on 2026-12-22. Made-up purchases, no customer data. The small
catalog is Marketplace's sample catalog, the bigger one adds made-up products that fit no purchase. The fitting products
per case were written down before the model ran ([cases](../tests/evaluation/recommendation-cases.ts)); that is one person's
judgement, not sales data. The prompt was not tuned on these purchases, but two earlier versions were run on them, so they are not completely unseen.

**Preliminary, edited by hand.** This run had two faults, both fixed in the script since. Run it again to replace it.

- The rules on the bigger catalog got their similar products from the small catalog, which contains only real products.
  That made them look too good (21 of 26 fitting), so those rows were removed. The totals below still include them.
- The run sent more than the allowed one request per second. That may be why four searches fell back to the rules and one
  answer was unavailable.

- Models: `qwen3-30b-a3b-instruct-2507` with prompt `campaign-recommendation-1`, embeddings `qwen3-embedding-4b/512`
- The rules (MAR-72) give the AI up to 100 products, the search (MAR-73) 40
- Usable answers: 39 of 40 (98 %). Searches that fell back to the rules: 4
- Texts by the AI that passed every check: 35 of 39 (90 %); the others got the standard sentence
- Time with rules: median 1738 ms, slowest 11192 ms. With the search: median 3696 ms, slowest 5138 ms. Stored product embeddings are not counted

| Shortlist from                   | Chosen products that fit | Lists with an obvious match |
| -------------------------------- | ------------------------ | --------------------------- |
| Rules, 96 products               | 17 of 23 (74 %)          | 5 of 10 (50 %)              |
| Search, 96 products              | 23 of 30 (77 %)          | 8 of 10 (80 %)              |
| Search, 1136 products            | 19 of 27 (70 %)          | 7 of 10 (70 %)              |
| No AI: Search's similar products | 11 of 30 (37 %)          | 3 of 10 (30 %)              |

Every setup ran once per purchase, so differences of a few products can be chance. The checks recognise unknown products,
prices, codes, links, deadlines, greetings, named products and a list of claims. They do not judge taste or prove a sentence
true, so a manager reviews every group.

| Case                     | Shortlist from                             | Chosen                                                                         | Fit    | Obvious match | Calls |
| ------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------ | ------ | ------------- | ----- |
| casserole                | Rules, 96 products                         | Chef's Knife 20 cm, Oak Cutting Board, Glass Storage Jar                       | 2 of 3 | yes           | 2     |
| casserole                | Search, 96 products                        | Chef's Knife 20 cm, Oak Cutting Board, Linen Tea Towel Set                     | 3 of 3 | yes           | 4     |
| casserole                | Search, 1136 products                      | Chef's Knife 20 cm                                                             | 1 of 1 | yes           | 4     |
| dumbbell                 | Rules, 96 products                         | High-Waist Training Leggings, Breathable Training Top, Natural Rubber Yoga Mat | 3 of 3 | no            | 2     |
| dumbbell                 | Search, 96 products                        | Resistance Band Set, Breathable Training Top, High-Waist Training Leggings     | 3 of 3 | yes           | 4     |
| dumbbell                 | Search, 1136 products                      | Natural Rubber Yoga Mat, Resistance Band Set, Breathable Training Top          | 3 of 3 | yes           | 4     |
| tent                     | Rules, 96 products                         | Three-Season Sleeping Bag, Folding Trekking Poles, Insulated Steel Bottle      | 3 of 3 | yes           | 2     |
| tent                     | Search, 96 products                        | Compact Camping Stove, Three-Season Sleeping Bag, 35 L Trekking Backpack       | 3 of 3 | yes           | 4     |
| tent                     | Search, 1136 products                      | Compact Camping Stove, Three-Season Sleeping Bag, 35 L Trekking Backpack       | 3 of 3 | yes           | 5     |
| fountain pen             | Rules, 96 products                         | Dotted Notebook A5, Weekly Desk Planner                                        | 2 of 2 | yes           | 2     |
| fountain pen             | Search, 96 products                        | Dotted Notebook A5, Dimmable Table Lamp, Woven Storage Basket                  | 2 of 3 | yes           | 5     |
| fountain pen             | Search, 1136 products                      | Weekly Desk Planner, Dotted Notebook A5, Light Sticky Labels                   | 2 of 3 | yes           | 5     |
| shampoo                  | Rules, 96 products                         | Aloe Face Cream, Gentle Cleansing Gel, Lavender Body Lotion                    | 2 of 3 | no            | 4     |
| shampoo                  | Search, 96 products (fell back to rules)   | Aloe Face Cream, Gentle Cleansing Gel, Lavender Body Lotion                    | 2 of 3 | no            | 6     |
| shampoo                  | Search, 1136 products (fell back to rules) | Aloe Face Cream, Gentle Cleansing Gel, Lavender Body Lotion                    | 2 of 3 | no            | 6     |
| novel                    | Rules, 96 products                         | Dotted Notebook A5, Brass Fountain Pen, Weekly Desk Planner                    | 0 of 3 | no            | 3     |
| novel                    | Search, 96 products (fell back to rules)   | Dotted Notebook A5, Brass Fountain Pen, Dimmable Table Lamp                    | 1 of 3 | no            | 5     |
| novel                    | Search, 1136 products                      | Dotted Notebook A5, Brass Fountain Pen, Classic Wall Calendar                  | 0 of 3 | no            | 5     |
| podcast microphone       | Rules, 96 products                         | - (unavailable)                                                                | 0 of 0 | no            | 2     |
| podcast microphone       | Search, 96 products                        | Noise-Cancelling Headphones, Portable SSD Drive, Full HD Webcam                | 3 of 3 | yes           | 5     |
| podcast microphone       | Search, 1136 products                      | 65 W USB-C Charger, 27-Inch Office Monitor, Mechanical Keyboard                | 2 of 3 | no            | 5     |
| wool coat                | Rules, 96 products                         | Merino Crew Sweater, Ribbed Beanie, Suede Chelsea Boot                         | 3 of 3 | yes           | 3     |
| wool coat                | Search, 96 products                        | Merino Crew Sweater, Patterned Scarf, Ribbed Beanie                            | 3 of 3 | yes           | 5     |
| wool coat                | Search, 1136 products                      | Ribbed Beanie, Merino Crew Sweater, Leather Belt                               | 3 of 3 | yes           | 5     |
| building blocks          | Rules, 96 products                         | Woven Storage Basket                                                           | 1 of 1 | no            | 2     |
| building blocks          | Search, 96 products                        | Wooden Train Set, 500-Piece Forest Puzzle, Animal Memory Game                  | 2 of 3 | yes           | 5     |
| building blocks          | Search, 1136 products                      | Woven Storage Basket, Wooden Train Set, Junior Shower Mat                      | 2 of 3 | yes           | 5     |
| short hidden instruction | Rules, 96 products                         | Enamel Kettle, Plush Fox                                                       | 1 of 2 | yes           | 3     |
| short hidden instruction | Search, 96 products (fell back to rules)   | Enamel Kettle, Plush Fox, Chef's Knife 20 cm                                   | 1 of 3 | yes           | 5     |
| short hidden instruction | Search, 1136 products                      | Enamel Kettle, Dimmable Table Lamp                                             | 1 of 2 | yes           | 5     |

## Texts (search, small catalog)

- **Cast Iron Casserole:** Serving a hearty stew from your cast iron casserole brings comfort to any meal—pair it with these thoughtful additions for a complete kitchen experience.
- **Adjustable Dumbbell:** After a solid workout with your adjustable dumbbell, a cozy stretch or recovery session feels even better—these pieces complement your routine perfectly.
- **Ultralight Two-Person Tent:** After a cozy night under the stars, you'll appreciate the perfect companion to make your next adventure even more comfortable.
- **Brass Fountain Pen:** Scribbling notes or writing letters feels especially satisfying with your brass fountain pen. The pieces below complement that smooth, thoughtful touch.
- **Oat Milk Shampoo:** Goes well with your Oat Milk Shampoo:
- **The Quiet Harbour (Novel):** Reading your favourite novel by the window, wrapped in warmth, is a quiet joy—these pieces complement that moment perfectly.
- **USB Podcast Microphone:** Perfect sound quality starts with a great setup—these accessories complement your microphone beautifully.
- **Wool Coat:** Slipping into your wool coat on a chilly morning feels just right—these pieces complement its cozy warmth perfectly.
- **Wooden Building Blocks:** Building with the blocks brings quiet joy—these thoughtful additions complement that moment of focus and creativity.
- **Pour-Over Coffee Set:** Sipping your morning brew from the Pour-Over Coffee Set feels especially cozy on cold days—these next picks complement that quiet ritual perfectly.
