import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import { getStoredRole, isBusinessLike, useAuth } from "./lib/auth";
import { useMe } from "./lib/me";
import { CartProvider } from "./lib/cart";
import PageMeta from "./lib/pageMeta";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyOtp from "./pages/VerifyOtp";
import Dashboard from "./pages/Dashboard";
import ProfileSetup from "./pages/ProfileSetup";
import PartyDetailsPage from "./pages/PartyDetails";
import AccountPage from "./pages/Account";
import EarningsPage from "./pages/Earnings";
import PayoutMethodPage from "./pages/PayoutMethod";
import PaymentsPage from "./pages/Payments";
import Discover from "./pages/Discover";
import BoardPage from "./pages/Board";
import CampaignNew from "./pages/CampaignNew";
import CampaignList from "./pages/CampaignList";
import CampaignDetailPage from "./pages/CampaignDetail";
import CartPage from "./pages/CartPage";
import MessagesPage from "./pages/Messages";
import NotificationsPage from "./pages/Notifications";
import MyInvitations from "./pages/MyInvitations";
import ContractsList from "./pages/ContractsList";
import ContractPage from "./pages/ContractPage";
import CheckoutPage from "./pages/Checkout";
import DisputesPage from "./pages/Disputes";
import DisputeDetailPage from "./pages/DisputeDetail";
import AdminDisputesPage from "./pages/AdminDisputes";
import AdminReportsPage from "./pages/AdminReports";
import AdminStatsPage from "./pages/AdminStats";
import PublicProfilePage from "./pages/PublicProfile";
import Onboarding from "./pages/Onboarding";
import MarketingPage, { BRANDS_PAGE, CREATORS_PAGE, PRICING_PAGE } from "./pages/MarketingPage";
import Guide from "./pages/Guide";
import GuideLanding from "./pages/GuideLanding";
import GuidesIndex from "./pages/GuidesIndex";
import ArticlePage from "./pages/ArticlePage";
import { INFLUENCEURS_AU_BENIN } from "./content/influenceursAuBenin";
import Unsubscribe from "./pages/Unsubscribe";
import LegalPage, { PRIVACY_DOCUMENT, TERMS_DOCUMENT } from "./pages/LegalPage";
import NotFound from "./pages/NotFound";

/* Campaigns are a brand-side artifact. The API answers 403 ("Only businesses
   and agencies can create campaigns.") to a creator, so hiding the create
   button is not enough — a bookmark or a typed URL would still land on a form
   whose only possible outcome is an error. A creator's equivalent of a
   campaign is a package on their profile, so they go back to the dashboard.
   Agencies buy like businesses do, hence isBusinessLike rather than a
   comparison against "business".

   The cart is guarded by the same wrapper for the same reason: checking out
   runs the identical role check server-side, and a creator who typed /cart
   would be looking at a basket they can never order.

   /payments is the third: GET /payments/spend filters on business_user_id,
   and a creator is on no escrow as the buyer, so the endpoint answers them
   four empty maps. Their equivalent is /earnings, and the two are separate
   screens rather than one because A BUYER PAYS GROSS WHILE A CREATOR RECEIVES
   NET — the commission comes off the release, not the payment — and because
   refunds are a real line in a buyer's ledger and money that never arrived in
   a creator's. */
function BrandOnly({ children }: { children: ReactNode }) {
  if (!isBusinessLike(getStoredRole())) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

/* The mirror image of BrandOnly. Invitations flow to creators: a business
   sends them, it never receives one, so /campaigns/invitations/mine can only
   ever answer a business with an empty list. A business's equivalent view is
   the proposals on its own campaign — that is where the answers to its
   invitations actually arrive — so it goes back to the dashboard rather than
   sitting on a page that is empty by construction. Agencies buy the way
   businesses do, hence isBusinessLike.

   Earnings are guarded by the same wrapper for the same reason, and it is
   worth spelling out: GET /payments/earnings answers a business with empty
   totals and an empty list ON PURPOSE. What a buyer wants there is SPEND,
   which is a different question with the opposite sign — commission is not
   deducted from it, refunds belong in it, and "pending" means money already
   gone from their wallet rather than money coming into it. Answering both
   from one endpoint would make every field mean two things, so buyer-side
   spend has its own endpoint (GET /payments/spend) and its own screen at
   /payments. A business sent away from here has somewhere to go.

   THE OPEN BOARD IS THE STRONGEST CASE FOR THIS WRAPPER, because the API does
   not merely answer a brand emptily — GET /campaigns/open answers it 403. A
   brief carries a budget, a deadline and the shape of a brand's plans for the
   quarter, which is competitive information: discovery search is public
   because a creator's storefront exists to be seen, and the board is the
   opposite of that. A brand that typed /board would get an error page where
   its competitors' budgets were never going to be. */
function CreatorOnly({ children }: { children: ReactNode }) {
  if (isBusinessLike(getStoredRole())) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

/* The admin surface. The comment that used to sit on the route below said
   "Admin is not a role in this app — there is no admin login and
   getStoredRole cannot answer for one — so there is nothing here to ask."

   The first clause is still true: admin is a FLAG beside a role, not a fourth
   role, so an admin is also an ordinary marketplace user and getStoredRole
   answers "business" or "influencer" for them like anybody else. The rest was
   only true for as long as the frontend had no other source. There is an
   admin login — get_current_admin has required a real bearer token belonging
   to a user with is_admin ever since the X-Admin-Id header was removed — and
   /auth/me now reports the flag. So the question can be asked, and this asks
   it instead of letting the page render empty against a wall of 403s.

   THE ORDER OF THESE THREE CHECKS IS THE DESIGN, and it is the same trap
   PR #148 fixed in AuthProvider. MeProvider starts with me = null AND
   loading = false, only setting loading true once its effect runs — so a
   guard keyed on `loading` would fall through on the very first render, find
   no me, and bounce an admin away from a page they are entitled to. Waiting
   on `me` itself covers both that pre-effect frame and the request in flight.

   Rendering null while we do not yet know is deliberate. Every alternative
   guesses, and both guesses are wrong: sending an admin to the dashboard, or
   showing a non-admin the dispute queue for a frame. */
function AdminOnly({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { me } = useMe();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (me === null) return null;
  if (!me.is_admin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    /* The cart wraps the router rather than living on the cart page: the nav
       indicator has to read the count on every screen, and a basket that only
       existed while /cart was mounted would forget itself the moment the
       buyer went back to browsing profiles — which is the entire journey it
       exists to support. */
    <CartProvider>
      <BrowserRouter>
        {/* Renders nothing. It sets the title, the description, the canonical
            and html lang from the current route, which is the only way this
            app can have per-page metadata at all: one static index.html is
            served for every URL, so the head that ships has to be generic.

            INSIDE THE ROUTER AND ABOVE Routes. It needs useLocation, so it
            cannot sit beside CartProvider, and putting it above Routes rather
            than inside each page means one mount instead of forty, with no
            page able to forget it. See lib/pageMeta.ts for why the og: tags
            are deliberately NOT set here. */}
        <PageMeta />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify" element={<VerifyOtp />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/profile" element={<ProfileSetup />} />
          {/* WHO YOU ARE ON A CONTRACT, which is not the same question as how
              the market sees you and so is not a section of the form above.
              Nothing captured here is shown to the market: it is the legal
              name, address and registration details that get printed on every
              contract this account signs, read once at generation and then
              frozen onto the contract.

              NEITHER WRAPPER, for the plainest version of the reason /account
              has neither. A contract names two parties and both of them have
              to be identified on it, so there is no creator-only or brand-only
              form of this question: generation refuses with
              contract_business_party_missing or contract_creator_party_missing
              according to which side is short, and either side can be the one
              that is.

              UNDER /profile/ rather than at a top-level path of its own. The
              block is stored on the profile, the card that leads here is on the
              profile, and the screen's own back link goes there. Same
              reasoning that put the payout form under /settings/. */}
          <Route path="/profile/party" element={<PartyDetailsPage />} />
          {/* Neither wrapper, and deliberately. Every account signs in with
              an email address, has a password, is notified about things and
              may want to leave; the two sides of the market differ in what
              they DO on Kolabo, not in what an account is. */}
          <Route path="/account" element={<AccountPage />} />
          <Route path="/earnings" element={<CreatorOnly><EarningsPage /></CreatorOnly>} />
          {/* Beside /earnings because it is the other half of getting paid,
              and CreatorOnly for the plainest reason on this file: a brand is
              never paid out, so there is nothing here for one to fill in.
              This is also the screen a release depends on — with no wallet on
              file the money is owed and visible but cannot move — so it is
              worth a guard that sends a brand somewhere useful rather than a
              form it can only fail. The path is not free: payments/payouts.py
              deep-links a notification to /settings/payouts. */}
          <Route path="/settings/payouts" element={<CreatorOnly><PayoutMethodPage /></CreatorOnly>} />
          {/* The buyer's half of the same question. See BrandOnly above for
              why it is not the same route with a role branch inside it. */}
          <Route path="/payments" element={<BrandOnly><PaymentsPage /></BrandOnly>} />
          {/* Funding a contract, and the page the gateway sends the payer back to.
              BrandOnly on both: a creator never funds an escrow, and the API answers
              them 403 either way — a typed URL should not land on a payment form whose
              only possible outcome is a refusal.

              Two paths into ONE screen rather than two screens. "Here is what you owe"
              and "here is what happened" are the start and the end of one payment, and
              a separate return page would duplicate the polling, the error rendering
              and every terminal state. The literal /checkout/return is declared FIRST:
              react-router v6 ranks static segments above dynamic ones, but declaring it
              first makes the intent legible rather than relying on that. */}
          <Route path="/checkout/return" element={<BrandOnly><CheckoutPage /></BrandOnly>} />
          <Route path="/checkout/:contractId" element={<BrandOnly><CheckoutPage /></BrandOnly>} />
          <Route path="/discover" element={<Discover />} />
          {/* The open board: the briefs a creator can find without having been
              invited. Creators only, because the API says so with a 403. */}
          <Route path="/board" element={<CreatorOnly><BoardPage /></CreatorOnly>} />
          <Route path="/campaigns" element={<CampaignList />} />
          <Route path="/campaigns/new" element={<BrandOnly><CampaignNew /></BrandOnly>} />
          <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
          <Route path="/cart" element={<BrandOnly><CartPage /></BrandOnly>} />
          {/* Neither wrapper: a contract has two parties and the thread
              belongs to both of them, so there is no role for this route to
              ask about. The gate is the contract itself, and it is the
              server's — /messaging answers 403 to anybody without one. */}
          <Route path="/messages" element={<MessagesPage />} />
          {/* Neither wrapper either, for the plainest version of the same
              reason: both sides of the market are notified about things, and
              every route under /notifications takes its subject from the
              bearer token — there is no id in any of them for a role to be
              asked about. */}
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/invitations" element={<CreatorOnly><MyInvitations /></CreatorOnly>} />
          <Route path="/contracts" element={<ContractsList />} />
          <Route path="/contracts/:id" element={<ContractPage />} />
          {/* Neither wrapper, for the same reason as messages: a dispute is a
              claim on money held between two people and either of them may be
              the one making it. The gate is being a party to the escrow, and
              /payments answers 403 to anybody else. */}
          <Route path="/disputes" element={<DisputesPage />} />
          <Route path="/disputes/:id" element={<DisputeDetailPage />} />
          {/* Guarded on is_admin — see AdminOnly above. The server gate has
              not changed and is still the real one: every request this page
              makes carries a bearer token that get_current_admin checks. This
              only stops the page being reachable by somebody it will refuse. */}
          <Route path="/admin/disputes" element={<AdminOnly><AdminDisputesPage /></AdminOnly>} />
          {/* The second admin queue, guarded the same way and for the same
              reason: the server gate is get_current_admin on every request
              this page makes, and AdminOnly only stops somebody reaching a
              page that would refuse them. */}
          <Route path="/admin/reports" element={<AdminOnly><AdminReportsPage /></AdminOnly>} />
          {/* THE THIRD ADMIN ROUTE, AND THE ONLY ONE THAT IS NOT A QUEUE. The
              two above answer "what needs doing today" and are worked by
              whoever is handling disputes and reports. This one answers "is
              the marketplace working": revenue, signups, country mix. It is
              the one admin screen that somebody hired to work disputes has no
              business reading, which is why GET /admin/stats sits behind the
              full admin check rather than beside the queue endpoints.

              AdminOnly CANNOT YET EXPRESS THAT DIFFERENCE, and saying so here
              is the point of this comment. It asks one question, is_admin, so
              today it guards all three routes identically and the separation
              is only real on the server. When the moderator split lands, this
              route keeps the full check and the two above take the weaker one;
              until then, nobody but the founder is in ADMIN_EMAILS, which is
              what actually holds the line. */}
          <Route path="/admin/stats" element={<AdminOnly><AdminStatsPage /></AdminOnly>} />
          <Route path="/u/:userId" element={<PublicProfilePage />} />
          {/* THE THREE POSITIONING PAGES, AND THEY NOW CARRY CONTENT. Each
              took a titleKey and a bodyKey until this change, which was the
              right shape for the heading and single paragraph they held and
              the wrong shape for a page with sections, a step list and a
              computed worked example. They take a declared outline now,
              exactly as the two legal routes below take a LegalDocument, and
              the three constants are exported from the component beside it.

              Unwrapped, like /guide and the legal pages: these are the pages
              somebody reads while deciding whether to make an account. */}
          <Route path="/for-brands" element={<MarketingPage page={BRANDS_PAGE} />} />
          <Route path="/for-creators" element={<MarketingPage page={CREATORS_PAGE} />} />
          <Route path="/pricing" element={<MarketingPage page={PRICING_PAGE} />} />
          {/* THE USER GUIDE, AND IT IS UNWRAPPED FOR THE REASON THE TWO LEGAL
              ROUTES BELOW ARE. Half of that document is read by somebody who
              has not finished creating an account, which is the audience its
              first two sections are written for, and an app-store reviewer
              opens it cold with no session at all. A guide behind a login is
              a guide that cannot help anybody who is stuck at the login.

              NOT under /legal/, because this is not a legal document and that
              prefix was claimed for entity details, cookies and acceptable
              use. It sits at the top level beside /pricing and the two
              marketing pages, which is the company it actually keeps. */}
          <Route path="/guide" element={<Guide />} />
          {/* THE INDEX OF THE EBOOKS, AND IT IS WHAT MADE THE THREE PAGES
              BELOW REACHABLE. They shipped with nothing linking to them from
              anywhere on the site and no page at this path, so /guides matched
              the catch-all and rendered NotFound: the only way to a free ebook
              was to type its slug, which left the ads and the social posts as
              the single route in. The footer links here now, and so do the two
              positioning pages.

              DECLARED BEFORE THE DYNAMIC ONE, the way /checkout/return is
              above. react-router v6 ranks a static path above a dynamic
              segment wherever it sits, so this is about the next reader rather
              than about matching.

              Unwrapped, like the pages it leads to: the entire audience for a
              free ebook is people who do not have an account. */}
          <Route path="/guides" element={<GuidesIndex />} />
          {/* THE ARTICLES, EACH A STATIC ROUTE UNDER /guides/. Declared above
              the dynamic ebook route so the ebook table never sees these
              slugs; react-router v6 would rank a static path first anyway,
              so the order is for the next reader. An article is read on the
              page rather than mailed as a PDF, which is the whole difference
              from the three landings below: see pages/ArticlePage.tsx.
              Unwrapped for the same reason they are. */}
          <Route path="/guides/influenceurs-au-benin" element={<ArticlePage article={INFLUENCEURS_AU_BENIN} />} />
          {/* THE THREE EBOOK LANDING PAGES, ON ONE ROUTE. Unwrapped for the
              strongest version of the reason /guide above is: the entire
              audience for a free ebook is people who do not have an account,
              and a lead magnet behind a login generates no leads. Nothing
              here reads a token and the API endpoint behind the form requires
              none either.

              /guides/ IS NOT A TYPO OF /guide. The singular is the user guide
              above, which is one long document about how Kolabo works. The
              plural is the marketing ebooks, each at its own slug, and the
              slug is a permanent public identifier that the API stores on
              every request row. See pages/GuideLanding.tsx.

              THE PDFS LIVE UNDER THE SAME PREFIX AND DO NOT COLLIDE. The
              email links to /guides/<unguessable>.pdf, a real file in
              web/public/guides/, and nginx serves it through
              `try_files $uri $uri/ /index.html` before the SPA fallback is
              reached. This route only ever sees paths that are not files. */}
          <Route path="/guides/:slug" element={<GuideLanding />} />
          {/* THE OPT-OUT, AND IT HAS TO BE THE SHORTEST PATH IN THE PRODUCT.
              Reached by clicking the last line of a marketing email, often by
              a mail client's own prefetch of that link, with the address and
              a token in the query string. Unwrapped, like the pages above,
              because the reader of a marketing email need never have had an
              account: making somebody sign in to stop hearing from us is how
              a sender collects spam complaints instead of opt-outs.

              At the top level rather than under /legal/ or /account/: it is
              neither a legal document nor an account setting, and the path is
              baked into every email already sent (service.unsubscribe_url),
              so it is not free to move later. */}
          <Route path="/unsubscribe" element={<Unsubscribe />} />
          {/* THE TWO LEGAL DOCUMENTS, AND THEY ARE UNWRAPPED ON PURPOSE —
              unlike /admin/disputes above, whose lack of a guard is a gap
              waiting on an input. Nothing about a privacy policy or a set of
              terms is role-specific or account-specific: the people who most
              need to read them are deciding whether to make an account at
              all, and an app-store reviewer types the URL cold with no
              session. Wrapping either would make the pages unreachable to
              exactly the audience they exist for.

              Under /legal/ rather than at /privacy and /terms because these
              two will not be the last documents to live here: entity details,
              cookies and an acceptable-use page all belong in the same place,
              and a prefix claimed now costs nothing while a redirect later
              does. */}
          <Route path="/legal/privacy" element={<LegalPage doc={PRIVACY_DOCUMENT} />} />
          <Route path="/legal/terms" element={<LegalPage doc={TERMS_DOCUMENT} />} />
          {/* LAST, and it stays last so the file reads the way it behaves.
              react-router v6 ranks a bare * below every other pattern wherever
              it sits, so this is about the next reader rather than about
              matching, and lib/siteRoutes.test.ts holds it there.

              Until this existed an unmatched URL matched nothing and rendered
              nothing: no header, no footer, a blank white page. That is how a
              mistyped /legal/privacy looked to an app-store reviewer, which is
              the case that made it worth fixing rather than noting. See
              pages/NotFound.tsx for why it answers HTTP 200. */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </CartProvider>
  );
}
