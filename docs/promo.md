# OPTIMICSE promotional site

The site lives in `promo/` and has no frontend dependencies. The current web app still starts with `npm start` and uses its existing routes and backend. Deploy the promo independently so existing accounts and web app links keep working. Leave the current domain in place until you decide where the coach workspace will live.

## Preview on iPhone over Wi-Fi

1. Connect your Mac and iPhone to the same Wi-Fi. Avoid a guest network that blocks connections between devices.
2. From the repository, run `python3 scripts/preview-promo.py --lan`. Keep Terminal open. You should see a preview URL with port 4174. On the Mac, open [the local preview](http://127.0.0.1:4174/).
3. In a second Mac Terminal window, run `ipconfig getifaddr en0`. If nothing prints, open System Settings → Wi-Fi → Details → TCP/IP and find the Wi-Fi IP address.
4. In iPhone Safari, type the complete address, for example `http://192.168.1.42:4174/`, substituting your Mac’s address. Try the mobile menu, FAQ, footer links and download section. Visit `/join/ABC123` on that same address to check the invite preview.
5. If Safari cannot connect, check that the Mac preview works, use the Wi-Fi address instead of `localhost`, and allow incoming connections for Python if the Mac firewall asks. Try a network that allows device-to-device connections if the current Wi-Fi isolates clients. Press Control-C in the server terminal when done. Omit `--lan` for Mac-only testing.

The preview uses sample content. Forms show their inactive state locally, and store links stay in the coming-soon state until configured.

## Deploy with Netlify

1. Commit the promo files to your GitHub repository. In Netlify, import it as a new site, leave the build command blank, and set the publish directory to `promo`. Keep the existing web deployment separate.
2. Add a dedicated domain or subdomain, finish DNS setup, and verify HTTPS. In `promo/index.html`, replace the social preview image URL with an absolute HTTPS URL and set the canonical URLs to the promotional domain. Set `webAppUrl` in `promo/site-config.js` to the existing web app address if you want a link to it.
3. Replace the mission, team and athlete placeholders using approved content. Duplicate one spotlight article to add an athlete. Optimize photos to WebP with width and height attributes, descriptive alt text and lazy loading below the fold. Obtain written permission for every published athlete name, photo or quote, including parental permission for minors.
4. Verify the operator, effective date, contact address, exact data collection, processors, retention and age eligibility. Have counsel and the school or club review the Terms and Privacy Policy, and remove the draft notices and noindex directives once approved. Use the final public HTTPS URLs in the store forms.
5. Enable [Netlify Forms detection](https://docs.netlify.com/manage/forms/setup/) and redeploy. In `site-config.js`, enable the waitlist and support forms and set a monitored support address. Redeploy and submit test requests to all three forms. Verify that the entries arrive in Netlify, configure notifications to the monitored inbox, and verify deletion requests through the account email before removing records. Delete the test submissions afterward. Update the waitlist and legal copy to reflect the actual operator and process before collecting emails.
6. If available in your plan, enable [Netlify Web Analytics](https://docs.netlify.com/manage/monitoring/web-analytics/overview/) in the dashboard and document it in the privacy policy. It uses server logs and has no tracking script or cookies. Keep invite codes out of any audience reports you export.
7. When store listings are live, fill in the two store URLs and the numeric Apple App Store ID in `site-config.js`. Generate a QR image for your HTTPS `/download/` page, save it in `promo/assets/`, and set `downloadQrImage` to its root-relative URL. Confirm that scanning from an iPhone opens the App Store and that Android goes to Google Play. The QR stays hidden until its image and at least one store are configured. Set the social profile URLs when available.
8. During the Expo build, configure iOS Universal Links and Android App Links for `/join/*`. Put the real platform association files under `promo/.well-known/` and test their URLs over HTTPS. Configure `joinUrlPrefix` to the app’s registered scheme and join route. An installed app should open to the join screen and show the intended code. Without the app, the invite page displays the code and store choices. After installing, the athlete can enter the same code in the app. Test with and without the app on both platforms.

Use the Apple and Google listing dashboards to verify final store requirements. Website configuration alone cannot enable native link handling or delete app data. The account deletion backend ships with Track A.
