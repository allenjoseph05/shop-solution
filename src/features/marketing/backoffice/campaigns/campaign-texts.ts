// User-facing texts of the campaign and Outbox screens (MAR-24). Kept in one place so tests use them.

export const campaignTexts = {
  heading: "Campaigns",
  newHeading: "New campaign",
  editHeading: "Edit campaign",
  loading: "Loading campaigns …",
  loadingOne: "Loading campaign …",
  empty: "No campaigns yet.",
  emptyFiltered: "No campaigns match this filter.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to manage campaigns.",
  notFound: "This campaign does not exist.",
  checkFields: "Please check the marked fields.",
  created: (name: string) => `Campaign "${name}" was saved as a draft.`,
  saved: "Changes saved.",
  sendLater: "Save the draft first, then you can send or schedule it.",
  notEditable:
    "This campaign was already sent and can no longer be edited. The page now shows its current state.",
  personal: {
    legend: "Personal touches",
    hint: "Added for each subscriber when the campaign is sent. Subscribers without a linked customer account get the guest version.",
    greetByName: "Greet customers by first name",
    suggestProducts: "Recommend products based on past orders",
    previewAs: "Preview as",
    known: "Known customer",
    guest: "Guest",
    lastBought: (name: string) => `Customers who last bought ${name}`,
    sample:
      "The name is an example, and so are the products unless you chose them. Products that are sold out, or that the customer already has, are left out when the email is sent.",
  },
  previewNote:
    'When sent, each email gets a tracked shop link ("Visit our shop: …/m/c/…") and an unsubscribe link. Links you write in the body are sent as they are.',
  confirmTitle: (name: string) => `Send "${name}"?`,
  confirmCount: (count: number) =>
    `This will email ${count} ${count === 1 ? "subscriber" : "subscribers"} (status: subscribed). This cannot be undone.`,
  noRecipients: "No subscribed recipients. Nobody would receive this campaign.",
  countLoading: "Counting recipients …",
  countUnavailable:
    "The number of recipients could not be loaded. Close the dialog and try again.",
  alreadySent:
    "This campaign has already been sent. It was not sent again. The page now shows its current state.",
  sent: (count: number) =>
    `Sent to ${count} ${count === 1 ? "recipient" : "recipients"}.`,
  field: {
    nameRequired: "Enter a name.",
    nameLong: "Use at most 200 characters.",
    subjectRequired: "Enter a subject.",
    subjectLong: "Use at most 300 characters.",
    bodyRequired: "Enter the email text.",
    recommendationsUnfinished: (names: string[]) =>
      `Add a text and at least one product, or leave the group out: ${names.join(", ")}.`,
  },
} as const;

export const recommendationTexts = {
  heading: "Recommendations by last purchase",
  intro:
    "Each group gets the email above plus a short text and up to 3 products that go with what they last bought. The AI sees the email, the purchased product and the catalog, never who bought it.",
  loading: "Loading past purchases …",
  groupsUnavailable: "Past purchases could not be loaded.",
  noPurchases:
    "No confirmed subscriber with a customer account has a purchase from the last 12 months, so nobody would get products. This is checked again when the campaign is sent.",
  reach: ({
    groups,
    customersWithPurchase,
    subscribers,
  }: {
    groups: { customers: number }[];
    customersWithPurchase: number;
    subscribers: number;
  }) => {
    const shown = groups.reduce((sum, group) => sum + group.customers, 0);
    const others = customersWithPurchase - shown;
    return [
      `${customersWithPurchase} of ${subscribers} subscribers bought something in the last 12 months.`,
      others
        ? `The ${groups.length} largest groups are below. The other ${others} get similar products.`
        : "",
      "Everyone else gets only the email above.",
    ]
      .filter(Boolean)
      .join(" ");
  },
  draftAll: "Choose products with AI",
  draftOthers: "Choose products with AI for the other groups",
  needsEmail: "Write or generate the subject and email text first.",
  progress: (name: string, step: number, total: number) =>
    `Choosing products for ${name} (${step} of ${total}) …`,
  aiUnavailable:
    "The AI is not available right now. You can choose products yourself. Groups without your choice get similar products.",
  signedOut: "You are signed out. Sign in again in another tab, then continue.",
  checkEmail: "The subject or email text is too long for the AI.",
  nothingFound: (names: string[]) =>
    `The AI found nothing suitable for: ${names.join(", ")}. Choose products yourself, or these customers get similar products.`,
  lastBought: (name: string) => `Last bought: ${name}`,
  customers: (count: number) =>
    `${count} ${count === 1 ? "customer" : "customers"}`,
  similarOnly: "Gets similar products from the shop.",
  chooseYourself: "Choose yourself",
  chooseYourselfFor: (name: string) => `Choose products yourself for ${name}`,
  standardMessage: (name: string) => `Goes well with your ${name}:`,
  message: "Text above the products",
  reason: (reason: string) => `AI's reason: ${reason}`,
  searchedFor: (searches: string[]) =>
    `The AI searched the shop for: ${searches.join(", ")}`,
  noProducts: "No products yet. Add at least one, or leave this group out.",
  alreadyOwned: "These customers already have this product.",
  alreadyListed: "This product is already in the list.",
  draftAgain: "Choose again with AI",
  leaveOut: "Leave out",
} as const;

export const outboxTexts = {
  heading: "Outbox",
  intro:
    "Every email the marketing module has stored instead of sending it to a mail server.",
  loading: "Loading emails …",
  empty: "No emails yet. Sign up a subscriber or send a campaign.",
  emptyFiltered: "No emails match these filters.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to view the Outbox.",
  notFound: "This email does not exist.",
  kind: { confirmation: "Confirmation", campaign: "Campaign" },
} as const;
