import { createHash } from "node:crypto";
import type { CatalogProduct } from "../../utils/campaign-recommendation";
import { CATALOG } from "./recommendation-cases";

// About 1,000 made-up products that fit none of the purchases in recommendation-cases.ts. They show what
// happens to the shortlist when the catalog grows. Half share the sample catalog's categories.

const KINDS: Record<string, string[]> = {
  "home-kitchen": [
    "Curtain Rod",
    "Shower Mat",
    "Laundry Hamper",
    "Doormat",
    "Ironing Board",
    "Toilet Brush",
  ],
  electronics: [
    "Doorbell Camera",
    "Label Printer",
    "Smoke Detector",
    "Baby Monitor",
    "Car Dash Camera",
    "Electric Shaver",
  ],
  clothing: [
    "Swim Shorts",
    "Pyjama Set",
    "Bow Tie",
    "Bathrobe",
    "Rain Poncho for Kids",
    "Work Overall",
  ],
  shoes: ["Flip-Flops", "Ballet Slippers", "Garden Clogs", "Football Boots"],
  "books-stationery": [
    "Tax Law Handbook",
    "Wall Calendar",
    "Document Shredder",
    "Sticky Labels",
  ],
  "toys-games": [
    "Water Pistol",
    "Remote Control Car",
    "Bubble Machine",
    "Trampoline",
  ],
  "beauty-personal-care": [
    "Nail Polish",
    "Beard Trimmer Oil",
    "False Lashes",
    "Perfume",
  ],
  "sports-outdoors": [
    "Golf Putter",
    "Ice Hockey Stick",
    "Fishing Reel",
    "Dartboard",
    "Snorkel Mask",
  ],
  garden: [
    "Garden Hose",
    "Lawn Mower",
    "Plant Pot",
    "Hedge Trimmer",
    "Bird Feeder",
  ],
  automotive: [
    "Wiper Blade",
    "Car Battery",
    "Tyre Pump",
    "Roof Box",
    "Seat Cover",
  ],
  pets: ["Dog Leash", "Cat Tree", "Aquarium Filter", "Hamster Wheel"],
  office: ["Filing Cabinet", "Whiteboard", "Laminator", "Hole Punch"],
  "tools-diy": [
    "Cordless Drill",
    "Paint Roller",
    "Spirit Level",
    "Tile Cutter",
  ],
  music: ["Violin Bow", "Drum Sticks", "Guitar Strap", "Trumpet Mute"],
};
const STYLES = [
  "Classic",
  "Compact",
  "Deluxe",
  "Eco",
  "Family",
  "Foldable",
  "Junior",
  "Large",
  "Light",
  "Pro",
  "Retro",
  "Slim",
  "Sturdy",
  "Travel",
  "Urban",
  "XL",
];
const COLOURS = ["Black", "Blue", "Green", "Red", "White"];

export const OTHER_PRODUCTS: CatalogProduct[] = Object.entries(KINDS).flatMap(
  ([category, kinds]) =>
    kinds.flatMap((kind, k) =>
      STYLES.map((style, i) => {
        const name = `${style} ${kind}`;
        return {
          productId: `other ${name}`,
          name,
          category,
          attributes: { Color: COLOURS[(i + k) % COLOURS.length] },
        };
      }),
    ),
);

const position = ({ productId }: CatalogProduct) =>
  createHash("sha256").update(productId).digest("hex");
/** Both catalogs, mixed the same way every time: the rules pick in catalog order, so order must not help. */
export const BIG_CATALOG = [...CATALOG, ...OTHER_PRODUCTS].sort((a, b) =>
  position(a) < position(b) ? -1 : 1,
);
