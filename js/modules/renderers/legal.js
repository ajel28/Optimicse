import { CONTACT_EMAIL, MINIMUM_AGE, OPERATOR, UPDATED } from '../legal.js';
import { layout } from '../router.js';

const contact = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;
const page = (title, lede, sections) => layout(title, lede, `<p class="notice">Last updated ${UPDATED}</p>${sections.map(([heading, body]) =>
  `<section class="band"><h2>${heading}</h2><div>${body}</div></section>`).join('')}`);

export function renderPrivacy() {
  return page('Privacy policy', `OPTIMICSE is run by ${OPERATOR}. We collect what you enter so the website and app can work, and we don’t sell it or use it for ads.`, [
    ['What we collect', `<dl class="pairs">
      <div><dt>Your account</dt><dd>Email address, name, username, and whether you’re a player or a coach. If you sign in with Google, we receive your name, email and picture from Google.</dd></div>
      <div><dt>Your profile, if you fill it in</dt><dd>Photo, date of birth, bio, sport, position, height, weight, dominant side, and club or school.</dd></div>
      <div><dt>Your training</dt><dd>Sessions, distance, speed, heart rate and the other numbers you log, notes, goals, saved drills, meals, and daily check-ins about sleep, energy, readiness and soreness.</dd></div>
      <div><dt>Your team</dt><dd>Which team you’re on, the plans your coach sets, and the templates coaches save.</dd></div>
    </dl><p>We don’t run advertising or analytics trackers. Our servers briefly use your internet address to limit abuse.</p>`],
    ['Who can see it', `<p>Your coach and teammates can see your name, username, photo and position. Your coach can also see any session you share, including its notes, and a summary of patterns in those shared sessions. You can turn that summary off in Settings.</p>
      <p>Private sessions, check-ins, meals, date of birth, height and weight are not shown to your coach or team.</p>`],
    ['Companies that help us', `<p>Auth0 handles sign-in. Google handles it too if you choose to sign in with Google. Render hosts the website and server, and our database provider stores your records. They process data for us so OPTIMICSE can run, and may do so in the United States. We may also share information when the law requires it.</p>`],
    ['On your device', `<p>This website keeps a copy of your account in your browser so pages open quickly, and it stays there after you sign out. On a shared computer, clear this site’s data in the browser when you finish. Auth0 uses cookies to keep you signed in.</p>`],
    ['How long we keep it', `<p>We keep your information while you have an account. If you leave a team, your coach keeps the sessions you had already shared with it.</p>
      <p>Deleting your account removes your sign-in, profile, training and team records, including sessions a former coach kept. If you’re a coach, it also deletes your team and its plan. We keep only the account ID and the time of deletion, for at least 30 days, to stop an old sign-in from restoring the data. Database backups can hold a copy until they expire.</p>`],
    ['Your choices', `<p>You can edit your profile, choose what to share, download your sessions from Training, and delete your account in <a href="#/settings">Settings</a>. To ask for a copy or a correction, or if you can’t sign in or delete your account there, email ${contact}.</p>`],
    ['Young athletes', `<p>You must be at least ${MINIMUM_AGE} to use OPTIMICSE. If you’re under 18, ask a parent or guardian first. If you believe a younger child has an account, email ${contact} and we’ll delete it.</p>`],
    ['Changes and questions', `<p>We’ll update this page when something changes, and tell you in the app or by email if the change is significant. Email ${contact} with any question.</p>`],
  ]);
}

export function renderTerms() {
  return page('Terms of service', `These terms are between you and ${OPERATOR}, who runs OPTIMICSE. By creating an account you agree to them.`, [
    ['This is a beta', '<p>OPTIMICSE is still being built. Features can change, break or go away, and the service may be unavailable at times. Download your sessions from Training if you want your own copy.</p>'],
    ['Your account', `<p>You must be at least ${MINIMUM_AGE}, and have a parent or guardian’s permission if you’re under 18. Give accurate details, keep your sign-in to yourself, and share a join code only with people who belong on the team.</p>`],
    ['Coaches', '<p>Invite only athletes you’re authorized to work with. Use what they share with you for coaching, and follow your club’s or school’s rules about their information.</p>'],
    ['Training and health', '<p>OPTIMICSE gives general training information. It isn’t medical advice, and it can’t see training you don’t log. Stop if something hurts, and talk to a qualified professional about pain, illness or injury.</p>'],
    ['Your content', '<p>What you enter stays yours. You allow us to store and show it as needed to run OPTIMICSE. Upload only photos and material you have permission to use, and don’t use the service to harass anyone, break the law or get into other people’s accounts.</p>'],
    ['Ending your account', '<p>You can delete your account in <a href="#/settings">Settings</a> at any time. We may suspend an account that breaks these terms or puts other people at risk.</p>'],
    ['Responsibility', '<p>OPTIMICSE is provided as it is, without warranties. As far as the law allows, we aren’t liable for losses that come from using it. Nothing here limits rights the law doesn’t let you give up.</p>'],
    ['Questions', `<p>Email ${contact}. If these terms change in a way that matters, we’ll tell you before the change applies.</p>`],
  ]);
}
