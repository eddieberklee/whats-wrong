# What's Wrong? — Working pitch

## Opening

What should a keyboard stand maker put in its next ad? Five comments about competing stands mention missing parts. Whalebone prints each stand in one piece. That gives us a headline before we spend a dollar on ads.

**What's Wrong? turns negative reviews of competing products into a short list of mistakes to avoid, with the comments behind every finding.**

## Demo plan

1. Enter a keyboard stand maker’s URL. Explain how CompanyEnrich confirmed the category and Amazon search supplied the product IDs for three competing listings. Use the [saved keyboard stand report](https://whats-wrong.icon-generator-edlee.workers.dev/?report=whalebone.shop) on stage and label it as a previous run.
2. Show the three leading themes. Click a competitor’s review count to isolate one product. Show its photo beside a complaint, then open the linked listing. Reset filters and inspect surface defects across all products. Nine of 35 negative comments matched this theme. The evidence came from one platform, even though several products were involved.
3. Open the ad below Missing parts. Compare it with the [one-piece design](https://www.whalebone.shop/faq). Explain how Micro passed a photo of the seller’s product to Replicate with a brief based on competitor complaints. Save the PNG and check the rendered design against the real stand.
4. Open the [iPhone Duo comparison](https://whats-wrong.icon-generator-edlee.workers.dev/?report=apple.com/iphone-duo). Of 48 negative comments about competing foldables, 20 describe display problems across Amazon, Reddit and Samsung Community. Open the comments and show how to trace one back to its product. Ask which display failure the team would test first.

## Judging rubric

Source — Micro GTM Automation Hackathon, judging slide 08. Judges score each criterion from 1 to 10. Each carries 20% of the total score out of 100.

> Complexity does not equal quality.

| Criterion | Weight | Judges’ wording | Evidence to collect |
| --- | ---: | --- | --- |
| Micro usage | 20% | Meaningful use of multiple complementary Micro endpoints. | Trace a domain through CompanyEnrich, a Crawl4AI listing and review, then a Replicate ad based on the target photo. |
| Versatility & reusability | 20% | Adaptable across industries, company sizes and teams. | Switch from acrylic stands to foldable phones with the same filters and evidence view. |
| Business impact | 20% | Saves time, reduces costs or generates revenue. | Time the manual and automated versions on the same input. Include endpoint fees and human review time. |
| Creativity & innovation | 20% | Original, clever or unconventional approach. | Turn a competitor’s missing screws into an ad about a one-piece design. |
| Execution & usability | 20% | Works reliably and is easy to set up and run. | Have a first-time user follow the README. Record setup time, repeat runs and recovery from a missing result. |

## Closing

Which ad would you test first? Compare a one-piece design message with an assembly message and measure clicks through to the product page. The [two research runs](build-log.md) cost $0.0581 combined in Micro charges. Six image drafts added $0.072, bringing the total to $0.1301. We still need a timed manual comparison before claiming time savings.

## Next experiment

A daily email could highlight new complaints, changes in source coverage and emerging workarounds. Establish stable review identifiers and a baseline first so repeat reviews do not look like new complaints.
