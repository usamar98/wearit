# AdRadar public campaign archive

WearIt's archive contains a selection of published fashion advertising images and videos. The homepage features one creative each from Meta, TikTok and YouTube. Featured cards use the archive and require no paid search. Each links to the public source for its original media and documented market. “Archive” describes a previously published creative. Current delivery and advertising spend require separate evidence.

## Meta campaigns

Marame's UK campaign pairs a fine-knit crewneck jumper with tapered chinos. The agency identifies the original portrait image as an ad run on Meta and publishes it in its case study. WearIt displays that image directly from the agency's site. [Fundal Media campaign and creative](https://www.fundalmedia.dk/cases/marame)

## TikTok campaigns

- Bee Inspired's first featured video shows its black cargo pants. TikTok identifies the British audience for the brand's June 2022 in-feed campaign. [TikTok for Business campaign and video](https://ads.tiktok.com/business/en-GB/inspiration/bee-inspired-tiktok-success-story)
- The Moncler preview shows the sponsored Bubble Up jacket challenge. TikTok documents in-feed ads in France and Italy. These are the campaign markets used in the archive. [TikTok for Business campaign and video](https://ads.tiktok.com/business/en-US/inspiration/moncler-236?redirected=1)

The source pages publish the videos in their HTML players. The archive references those MP4 URLs and retains the original case study on each result. Both videos played in a cross-origin HTML video player during verification.

## YouTube retail ads

Google's Best in Ads gallery identifies each retail advertiser, video ID and leaderboard market. Each record in `src/lib/brands/public-ad-records.json` with evidence `instream` or `shorts` came from the public retail feed for the listed market and format. For example, the US Shorts feed lists the Levi’s wide-leg jeans film and the UK In-stream feed lists ASOS Hotline. The gallery groups Australian and New Zealand reporting together, and its feed identifies the market as AU. WearIt follows the feed's AU code. Markets absent from the source do not match a country filter. [Google’s ad showcase](https://business.google.com/uk/ad-solutions/youtube-ads/best-ads/) · [US Shorts feed](https://www.gstatic.com/awmp/data/leaderboard/retail_us_all_shorts.json) · [UK In-stream feed](https://www.gstatic.com/awmp/data/leaderboard/retail_gb_all_instream.json)

To verify another ranked ad, substitute its lowercase market and recorded format in `https://www.gstatic.com/awmp/data/leaderboard/retail_{market}_all_{format}.json` and check `Country`, `Video_List[].video_id` and `customer_name`. Google updates the rankings, so historical entries can leave a feed.

## Advertiser-published campaign films

- UNIQLO France embeds the Tim Dessaint summer film and identifies the linen-and-cotton trousers, denim jacket and T-shirt it promotes. The official video's French title and publisher confirm the market. [UNIQLO France campaign](https://www.uniqlo.com/fr/fr/news/topics/2023080801/)
- Khaadi's Karachi press release records the December 11, 2020 launch of its winter campaign with Esra Bilgiç. The two videos are from Khaadi's own channel and belong to that campaign. [Khaadi campaign release](https://khaadipakistan.com/assets/documents/KhaadixEsra_Press_Release.pdf) · [Campaign film](https://www.youtube.com/watch?v=28lYJjJ4Cp4) · [Timeless Glamour film](https://www.youtube.com/watch?v=UZk9EJXCpCc)
- Limelight's official Pakistani store published its Eid Ready To Wear 2024 campaign and explicitly named Pakistan in the film's title. [Limelight campaign film](https://www.youtube.com/watch?v=QcqJc3WVeDk)

For advertiser-published films, the country is the documented publication or launch market. This is separate from a live library’s delivery filter. Every archived YouTube ID returned a player and thumbnail from YouTube's official oEmbed endpoint when checked. A publisher can later change embed availability or restrict playback in a viewer's region.
