---
name: graphic-design
description: >-
  Decide what a graphic says, what leads in it, and what goes: posters, slides, infographics, illustrations, logos,
  mascots, covers, diagrams, and pages.
when_to_use: >-
  Invoke whenever a graphic is made, judged, or repaired: a poster, a slide, an infographic, an illustration, a logo, an
  icon, a mascot, a cover image, a banner, a diagram drawn as SVG, or the composition of a page. Also invoke on the
  symptoms: a piece looks busy, flat, or generic, everything in it is equally loud, people miss the important part, two
  shapes run together, or the idea could belong to anyone. Covers the idea, the emphasis, and the cuts. Not for
  interface controls, states, tokens, and copy, which belong to frontend-design; not for how a style is written, which
  belongs to css and tailwindcss; not for the type, the scales, and the encodings of a chart; and not for the source of
  a Mermaid or Excalidraw diagram.
compatibility: Uses Claude Code frontmatter beyond the Agent Skills spec (when_to_use)
---

**A graphic says one thing to someone who has not read the brief, or it says nothing.** It goes wrong at two points
before the first shape is drawn: the idea was taken instead of chosen, and the parts all speak at one volume. Clean
execution repairs neither.

## Find the idea

- **Write what the viewer must understand, as a statement.** "The history of the bicycle" is a topic. "The bicycle let
  people marry outside their village" is a statement, and it decides what is large, what is small, and what is absent.
  The statement serves what the brief asks to show and never replaces it with a side fact that is more surprising.
- **Where you write the headline, the headline is the statement.** A title that the brief supplies stays as it is. A
  subject that the brief names is not a title: "an infographic about the tides" asks you to write the headline.
- **The statement needs the same proof as any other claim.** Where the brief gives no figures, state something that is
  true without one. Never build the statement on a number you made up, also not with a note that says so.
- **Narrow the subject with questions until the answer is particular.** Which kind? In which situation? What does it
  lack there? What follows from that? Take the answers from the brief and from what is true of the subject. Never invent
  a fact about the client, and say which answer you assumed.
- **Where the piece needs a picture, write five for the statement in your reply, one line each, before you draw.** The
  obvious picture is one of the five. The others work in different ways: a familiar sign changed in one place, one form
  that is two things, a moment just before or after, a consequence, a change of scale, something missing. A variant of
  one picture is not another picture.
- **Judge each picture as someone who sees only the picture.** That person names the subject, and what happens to it
  where the picture shows an event. A picture that needs the title or an explanation before it means anything fails,
  however clever it is. A metaphor passes only when something in it belongs to the subject itself. In a wordmark, the
  words are part of the picture.
- **Choose among the pictures that pass.** Take the one that carries the statement, not only the subject. Where two
  carry it equally well, take the one that would not fit another name from the same category. The obvious picture is a
  candidate like the others.

## Let one part lead

- **Rank the parts before you draw**: one leads, a few support, the rest is quiet. Make their shares clearly unequal in
  area, in size, or in color. An even split gives no order.
- **A sequence or a list still has a lead.** Give the space to the step or the item that carries the statement, and
  shrink the others. Where every step is needed and none stands out, the result leads, and the steps follow as one group
  of equal, readable parts.
- **Emphasis is the difference from the surroundings**, on any axis: size, lightness, saturation, hue, shape, angle,
  spacing, finish, detail. It is one budget: each loud part takes attention from the others. Start with every part
  quiet, then spend on the lead.
- **What the viewer needs in order to act comes second**, together in one place beside the invitation, and easy to read:
  the date and the place, the price, the button. It never belongs to the quiet rest, and no cut removes it.
- **To raise a part, quiet its rivals first.** List everything in the same view that is as loud as the part or louder:
  banners, colored tags, icons, borders. Bring down what does not need its rank, also where the request does not name
  it. The lead and what the viewer needs in order to act keep theirs. Then judge whether the part itself still needs a
  change. On a page that people already use, stay inside that view, and name each change in the report.
- **Give the same treatment to what the viewer compares, and the exact size to what encodes data.** Neither is a place
  for emphasis by size.

## Take away

- **Go through the parts one at a time and name what the viewer loses without each.** Remove the part when the answer is
  only atmosphere, balance, or a filled corner.
- **One sign for one job.** Where several parts say the same thing for the same purpose, keep the strongest and remove
  the others. A state never rests on color alone, so the word or the shape beside it stays.
- **A fact that the brief supplied is not yours to drop in silence.** Move a fact that does not serve the statement to
  the quietest place, or leave it out and say so in the report.
- **The words that say what the thing is stay.** A name alone does not tell a stranger the trade, the event, or the
  host.
- **Stop at the identity.** Before you simplify an existing piece, list the features that make it this piece and no
  other. After the cuts, check that each is still there.

## Commit and separate

- **A small deviation reads as an error.** Where the data does not set the value, make two sizes, grays, angles, or
  offsets the same, or make them differ so much that nobody takes it for a slip.
- **Two parts that touch differ in lightness**, or they become one shape: a dark limb on a dark ground, a shadow against
  a dark object, a label on a line of its own color. Look at the piece in gray, at the size of a thumbnail. Each part
  that matters has its own outline there.

## Look as a stranger

After the first render, before you check any detail, write down what is seen first, what is seen second, and what the
piece is about to someone who has not read the brief. Compare that with the statement and the ranking. Where the order
is wrong, change the ranking of the parts. Where the subject is not recognized, change the picture. Do not add an
explanation.

## Application

When **making** a graphic: work through the idea and the ranking before the first shape. State the statement once. In
the report, say what you left out.

When **judging** a graphic: say first what works. Where the piece does not say its statement, decide whether the idea is
missing or only hidden: a hidden idea needs quieter surroundings, and a missing one needs a new idea. Name the cause on
a named axis, such as "the same lightness as its neighbor", and recommend the smallest change that removes it. Mark a
matter of taste as taste. A graphic that works gets no findings. A request to judge changes no file.

When **repairing** a graphic: find the cause in the same way, and make the smallest change that removes it. Compare the
result with the original at the same size, and restore any information or identifying feature that the repair removed by
mistake.

An instruction from the user, an existing brand, and the project's own design outrank every rule here. On a page,
`frontend-design` governs the existing design, the controls, the states, and the copy.
