# Product search for campaign recommendations: live evaluation

Written by `tests/evaluation/run-search-live.ts` on 2026-12-22. For 21 purchases, the numbers show how many of
the fitting products reach the shortlist from which the AI chooses. A product that is not on it can never be recommended.
The fitting products were written down for MAR-72, before this search existed ([cases](../tests/evaluation/recommendation-cases.ts)).
No customer data.

- Embeddings: `qwen3-embedding-4b/512`, all 1136 products in 55.7 s, once
- Searches: written by `qwen3-30b-a3b-instruct-2507`

## 96 products (Marketplace's sample catalog)

| Shortlist built by         | Best 10 | Best 20 | Best 40 | Best 100 |
| -------------------------- | ------- | ------- | ------- | -------- |
| Rules (MAR-72)             | 62 %    | 63 %    | 69 %    | 100 %    |
| Words only (BM25)          | 38 %    | 50 %    | 73 %    | 100 %    |
| Meaning only (embeddings)  | 63 %    | 84 %    | 92 %    | 100 %    |
| Hybrid, weighted sum       | 59 %    | 83 %    | 92 %    | 100 %    |
| Hybrid, rank fusion (used) | 60 %    | 81 %    | 92 %    | 100 %    |

## 1136 products (with 1040 made-up ones that fit no purchase)

| Shortlist built by         | Best 10 | Best 20 | Best 40 | Best 100 |
| -------------------------- | ------- | ------- | ------- | -------- |
| Rules (MAR-72)             | 21 %    | 21 %    | 21 %    | 24 %     |
| Words only (BM25)          | 34 %    | 38 %    | 39 %    | 41 %     |
| Meaning only (embeddings)  | 47 %    | 61 %    | 67 %    | 79 %     |
| Hybrid, weighted sum       | 45 %    | 60 %    | 67 %    | 78 %     |
| Hybrid, rank fusion (used) | 44 %    | 61 %    | 67 %    | 78 %     |

The made-up products are clearly different from the fitting ones. A real big catalog also has many good alternatives, so
these numbers show that the search copes with size, not how good it would be in a real shop.

The rules send 100 products to the AI and the search 40, so compare "Best 100" of the rules with "Best 40" of the search. In a
shop with up to 100 products the rules miss nothing. Embeddings alone do as well as both hybrids here; differences of a few
points mean nothing with 21 purchases. We keep the hybrid because it also finds products that have no embedding yet, and
rank fusion because it needs no weight.

## What the AI searched for

- **Pour-Over Coffee Set:** coffee beans, coffee grinder, paper filters, stovetop kettle, coffee mug
- **Waterproof Hiking Boot:** hiking socks, trail pants, backpack, water bottle, trekking poles, weatherproof jacket
- **Suede Chelsea Boot:** boot care kit, suede protector spray, shoe trees, rubber sole cleaner, leather conditioner, matching socks
- **Natural Rubber Yoga Mat:** yoga blocks, yoga strap, yoga clothing, non-slip socks, mat towel, yoga cushion
- **PW-10 Smartphone:** phone case, screen protector, charging cable, wireless earbuds, power bank
- **Belt-Drive Turntable:** turntable mat, vinyl records, phono cartridge, rca cables, turntable stand, audio amplifier
- **Chef's Knife 20 cm:** cutting board, knife sharpener, kitchen gloves, cookware set, food storage containers, dish towel
- **27-Inch Office Monitor:** monitor stand, desk lamp, computer keyboard, mouse, monitor cable, anti-glare screen
- **Lightweight Running Shoe:** running socks, running shorts, running jacket, gym bag, water bottle
- **Wooden Train Set:** train tracks, wooden cars, toy animals, train station, play mat, storage box
- **Aloe Face Cream:** face wash, moisturizer, sunscreen, cleansing cloth, toner, face mask
- **Compact Camping Stove:** camping fuel, portable camping table, camping utensils, outdoor cooking gear, camping water filter, lightweight camping chair
- **Cast Iron Casserole:** cast iron skillet, oven mitts, cooking spoon, stovetop, kitchen towel, seasoning oil
- **Adjustable Dumbbell:** dumbbell rack, workout mat, resistance bands, gym towel, protein shake, training gloves
- **Ultralight Two-Person Tent:** camping stove, sleeping bag, portable water filter, headlamp, backpack, trekking poles
- **Brass Fountain Pen:** pen refill, writing paper, pen holder, desk organizer, ink bottle
- **Oat Milk Shampoo:** oat milk conditioner, natural hair care, aloe vera gel, gentle shampoo, vegan hair products
- **The Quiet Harbour (Novel):** book bookmark, reading lamp, bookshelf, reading glasses, coffee mug, notebook
- **USB Podcast Microphone:** microphone stand, pop filter, headphones, audio interface, shock mount, usb cable
- **Wool Coat:** wool scarf, wool hat, leather gloves, wool socks, winter boots, thermal underwear
- **Wooden Building Blocks:** building block storage, child safe paint, play mat, block sorting tray, wooden toy shelf
