import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const __dirname = dirname(fileURLToPath(import.meta.url));

const sourceDir = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'freelancer-finder-auth-'));
fs.copyFileSync(path.join(sourceDir, 'server.js'), path.join(tempDir, 'server.js'));
// Windows may block directory symlinks unless Developer Mode or elevated privileges are enabled.
// Prefer a symlink where permitted; fall back to copying dependencies so `npm test` works
// in a normal Windows terminal too.
try {
  fs.symlinkSync(path.join(sourceDir, 'node_modules'), path.join(tempDir, 'node_modules'), 'junction');
} catch (err) {
  if (!['EPERM', 'EACCES', 'ENOTSUP', 'EINVAL'].includes(err?.code)) throw err;
  fs.cpSync(path.join(sourceDir, 'node_modules'), path.join(tempDir, 'node_modules'), { recursive: true });
}
const port = 43000 + Math.floor(Math.random() * 1000);
let child;
function request(route, method = 'GET', body, token) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = http.request({ hostname: '127.0.0.1', port, path: route, method, headers: { ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => raw += chunk);
      res.on('end', () => { let data; try { data = JSON.parse(raw); } catch { data = raw; } resolve({ status: res.statusCode, data }); });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error('Server exited early');
    try { const r = await request('/api/health'); if (r.status === 200) return; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Server did not start');
}
(async () => {
  try {
    child = spawn(process.execPath, ['server.js'], { cwd: tempDir, env: { ...process.env, NODE_ENV: 'test', PORT: String(port), DATA_DIR: path.join(tempDir, 'data') }, stdio: 'ignore' });
    await waitForServer();
    const databaseFile = path.join(tempDir, 'data', 'freelancer_platform.json');
    const initialDatabase = JSON.parse(fs.readFileSync(databaseFile, 'utf8'));
    assert.deepEqual(initialDatabase.users, [], 'a fresh install must not seed sample users');
    assert.deepEqual(initialDatabase.freelancers, [], 'a fresh install must not seed sample freelancer profiles');
    assert.deepEqual(initialDatabase.projects, [], 'a fresh install must not seed sample projects');
    assert.deepEqual(initialDatabase.proposals, [], 'a fresh install must not seed sample proposals');
    assert.deepEqual(initialDatabase.messages, [], 'a fresh install must not seed sample messages');
    assert.deepEqual(initialDatabase.offers, [], 'a fresh install must not seed sample offers');
    assert.deepEqual(initialDatabase.communityPosts, [], 'a fresh install must not seed sample community posts');
    assert.deepEqual(initialDatabase.communityGroups, [], 'a fresh install must not seed sample community groups');
    const reg = await request('/api/auth/register', 'POST', { name: 'Test Client', email: 'auth-smoke@example.com', role: 'client', password: 'safe-pass-123' });
    assert.equal(reg.status, 201, 'new account should register');
    assert.ok(reg.data.token, 'registration should return session token');
    assert.equal(reg.data.user.email, 'auth-smoke@example.com');
    const duplicate = await request('/api/auth/register', 'POST', { name: 'Test Client', email: 'auth-smoke@example.com', role: 'client', password: 'safe-pass-123' });
    assert.equal(duplicate.status, 409, 'duplicate email should be rejected clearly');
    const login = await request('/api/auth/login', 'POST', { email: 'auth-smoke@example.com', password: 'safe-pass-123' });
    assert.equal(login.status, 200, 'registered account should log in');
    assert.ok(login.data.token, 'login should return session token');
    const wrong = await request('/api/auth/login', 'POST', { email: 'auth-smoke@example.com', password: 'wrong-password' });
    assert.equal(wrong.status, 401, 'wrong password should be rejected');
    const short = await request('/api/auth/register', 'POST', { name: 'Short Password', email: 'short@example.com', role: 'client', password: '123' });
    assert.equal(short.status, 400, 'short password should be rejected with validation');
    const freelancerReg = await request('/api/auth/register', 'POST', { name: 'Test Freelancer', email: 'freelancer-smoke@example.com', role: 'freelancer', password: 'safe-pass-456' });
    assert.equal(freelancerReg.status, 201);
    const profile = await request('/api/freelancer/profile', 'POST', { name:'Test Freelancer', title:'Web Developer', skills:'HTML, CSS', experience:'2 years', rate:100, availability:'Available', bio:'Test profile', portfolio:'', category:'Development', tools:'VS Code', education:'', workSamples:'Sample project', workType:'Short projects', languages:'Arabic, English', responseTime:'Within a day' }, freelancerReg.data.token);
    assert.equal(profile.status, 200, 'freelancer should save questionnaire/profile');
    const invalidPhoto = await request('/api/freelancer/avatar', 'POST', { avatar: 'data:image/jpeg;base64,AAAA' }, freelancerReg.data.token);
    assert.equal(invalidPhoto.status, 400, 'avatar endpoint must reject invalid image signatures');
    const unauthorizedPhoto = await request('/api/freelancer/avatar', 'POST', { avatar: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAAAAAAD/2w==' });
    assert.equal(unauthorizedPhoto.status, 401, 'avatar endpoint must require authentication');
    const photoDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAAAAAAD/2w==';
    const photoSave = await request('/api/freelancer/avatar', 'POST', { avatar: photoDataUrl }, freelancerReg.data.token);
    assert.equal(photoSave.status, 200, 'freelancer should save profile photo');
    assert.equal(photoSave.data.avatar, photoDataUrl);
    const clientPhotoAttempt = await request('/api/freelancer/avatar', 'POST', { avatar: photoDataUrl }, reg.data.token);
    assert.equal(clientPhotoAttempt.status, 403, 'clients must not upload freelancer profile photos');
    const profileAfterPhoto = await request('/api/freelancer/profile', 'POST', { name:'Test Freelancer', title:'Web Developer', skills:'HTML, CSS', experience:'2 years', rate:100, availability:'Available', bio:'Updated profile', portfolio:'', category:'Development', tools:'VS Code', education:'', workSamples:'Sample project', workType:'Short projects', languages:'Arabic, English', responseTime:'Within a day' }, freelancerReg.data.token);
    assert.equal(profileAfterPhoto.status, 200);
    assert.equal(profileAfterPhoto.data.profile.avatar, photoDataUrl, 'saving profile details must not overwrite the selected photo');
    const clientToken = reg.data.token;
    const unauthenticatedCommunity = await request('/api/community/posts', 'GET');
    assert.equal(unauthenticatedCommunity.status, 401, 'community feed should require sign-in');
    const clientPost = await request('/api/community/posts', 'POST', { content:'I need a freelancer for an online store.' }, clientToken);
    assert.equal(clientPost.status, 201, 'client should be able to publish a community post');
    assert.equal(clientPost.data.post.authorRole, 'client');
    assert.equal(clientPost.data.post.likeCount, 0);
    assert.equal(clientPost.data.post.commentCount, 0);
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2FkAAAAASUVORK5CYII=';
    const imagePost = await request('/api/community/posts', 'POST', { content:'Post with a small image', image:tinyPng }, clientToken);
    assert.equal(imagePost.status, 201, 'clients should be able to attach a supported image to a community post');
    assert.equal(imagePost.data.post.image, tinyPng, 'attached image should be returned to the author');
    const invalidImagePost = await request('/api/community/posts', 'POST', { content:'Invalid image', image:'data:text/html;base64,PHNjcmlwdD4=' }, clientToken);
    assert.equal(invalidImagePost.status, 400, 'community post image uploads must accept only supported image data URLs');
    const freelancerPost = await request('/api/community/posts', 'POST', { content:'I am a freelancer specializing in web design.' }, freelancerReg.data.token);
    assert.equal(freelancerPost.status, 201, 'freelancer should be able to publish a community post');
    assert.equal(freelancerPost.data.post.authorRole, 'freelancer');
    const clientCommunityFeed = await request('/api/community/posts', 'GET', undefined, clientToken);
    assert.equal(clientCommunityFeed.status, 200);
    assert.ok(clientCommunityFeed.data.posts.some((p) => p.id === clientPost.data.post.id), 'clients should see client posts in the shared feed');
    assert.ok(clientCommunityFeed.data.posts.some((p) => p.id === freelancerPost.data.post.id), 'clients should see freelancer posts');
    const freelancerCommunityFeed = await request('/api/community/posts', 'GET', undefined, freelancerReg.data.token);
    assert.ok(freelancerCommunityFeed.data.posts.some((p) => p.id === clientPost.data.post.id), 'freelancers should see client posts');
    assert.ok(freelancerCommunityFeed.data.posts.some((p) => p.id === freelancerPost.data.post.id), 'freelancers should see freelancer posts');
    const clientsOnlyFeed = await request('/api/community/posts?role=client', 'GET', undefined, freelancerReg.data.token);
    assert.ok(clientsOnlyFeed.data.posts.every((p) => p.authorRole === 'client'), 'feed role filter should filter client posts');
    const firstLike = await request(`/api/community/posts/${clientPost.data.post.id}/like`, 'POST', {}, freelancerReg.data.token);
    assert.equal(firstLike.status, 200);
    assert.equal(firstLike.data.liked, true, 'like should be recorded');
    const secondLike = await request(`/api/community/posts/${clientPost.data.post.id}/like`, 'POST', {}, freelancerReg.data.token);
    assert.equal(secondLike.data.liked, false, 'same user should be able to unlike a post');
    const communityComment = await request(`/api/community/posts/${clientPost.data.post.id}/comments`, 'POST', { content:'I can help with this.' }, freelancerReg.data.token);
    assert.equal(communityComment.status, 201, 'freelancer should be able to comment on client posts');
    const feedWithComment = await request('/api/community/posts', 'GET', undefined, clientToken);
    assert.ok(feedWithComment.data.posts.find((p) => p.id === clientPost.data.post.id).comments.some((c) => c.id === communityComment.data.comment.id), 'comments should be visible to both roles');
    const removedComment = await request(`/api/community/posts/${clientPost.data.post.id}/comments/${communityComment.data.comment.id}`, 'DELETE', undefined, freelancerReg.data.token);
    assert.equal(removedComment.status, 200, 'comment author should be able to delete their own comment');
    const sharePost = await request(`/api/community/posts/${clientPost.data.post.id}/share`, 'POST', {}, freelancerReg.data.token);
    assert.equal(sharePost.status, 200);
    assert.equal(sharePost.data.shareCount, 1, 'share action should increment its counter');
    const nonOwnerDelete = await request(`/api/community/posts/${clientPost.data.post.id}`, 'DELETE', undefined, freelancerReg.data.token);
    assert.equal(nonOwnerDelete.status, 403, 'users must not delete posts created by someone else');
    const ownerDelete = await request(`/api/community/posts/${freelancerPost.data.post.id}`, 'DELETE', undefined, freelancerReg.data.token);
    assert.equal(ownerDelete.status, 200, 'authors should be able to delete their own posts');

    const unauthenticatedGroups = await request('/api/community/groups', 'GET');
    assert.equal(unauthenticatedGroups.status, 401, 'community groups should require sign-in');
    const shortGroup = await request('/api/community/groups', 'POST', { name:'AB', description:'Too short group name test' }, clientToken);
    assert.equal(shortGroup.status, 400, 'group names shorter than 3 characters should be rejected');
    const clientGroup = await request('/api/community/groups', 'POST', { name:'Web Design Circle', topic:'Design', description:'A shared space for web designers to exchange ideas.' }, clientToken);
    assert.equal(clientGroup.status, 201, 'clients should be able to create a community group');
    assert.equal(clientGroup.data.group.isMine, true);
    assert.equal(clientGroup.data.group.memberCount, 1, 'group creator should start as a member');
    const freelancerGroupFeed = await request('/api/community/groups', 'GET', undefined, freelancerReg.data.token);
    assert.ok(freelancerGroupFeed.data.groups.some((g) => g.id === clientGroup.data.group.id), 'freelancers should see groups created by clients');
    const joinGroup = await request('/api/community/groups/' + encodeURIComponent(clientGroup.data.group.id) + '/join', 'POST', {}, freelancerReg.data.token);
    assert.equal(joinGroup.status, 200);
    assert.equal(joinGroup.data.joined, true, 'freelancers should be able to join shared groups');
    assert.equal(joinGroup.data.memberCount, 2);
    const leaveGroup = await request('/api/community/groups/' + encodeURIComponent(clientGroup.data.group.id) + '/join', 'POST', {}, freelancerReg.data.token);
    assert.equal(leaveGroup.status, 200);
    assert.equal(leaveGroup.data.joined, false, 'members should be able to leave groups');
    assert.equal(leaveGroup.data.memberCount, 1);

    const adminAttempt = await request('/api/auth/register', 'POST', { name: 'Fake Admin', email: 'fake-admin@example.com', role: 'admin', password: 'safe-pass-789' });
    assert.equal(adminAttempt.status, 403, 'public registration must never create admins');
    const unauthProject = await request('/api/projects', 'POST', { title:'Unauthorized', category:'Web', budget:250, deadline:'2026-11-01', details:'No token' });
    assert.equal(unauthProject.status, 401, 'project creation must require authentication');
    const project = await request('/api/projects', 'POST', { title:'Test landing page', category:'Web', budget:250, deadline:'2026-11-01', details:'A test project' }, clientToken);
    assert.equal(project.status, 201, 'authenticated client should create a project');
    const anonymousProjectFeed = await request('/api/projects?status=open', 'GET');
    assert.equal(anonymousProjectFeed.status, 200, 'open projects can be listed publicly');
    const anonymousPublicProject = anonymousProjectFeed.data.projects.find((item) => item.id === project.data.project.id);
    assert.ok(anonymousPublicProject, 'new open project should be included in the public listing');
    assert.equal(Object.hasOwn(anonymousPublicProject, 'clientId'), false, 'anonymous project listing must not expose internal client IDs');
    assert.equal(Object.hasOwn(anonymousPublicProject, 'escrowFunded'), false, 'anonymous project listing must not expose escrow information');
    const publicProjectDetail = await request(`/api/projects/${project.data.project.id}`, 'GET');
    assert.equal(publicProjectDetail.status, 200, 'open projects can be viewed publicly');
    assert.equal(Object.hasOwn(publicProjectDetail.data.project, 'clientId'), false, 'public project details must omit internal client IDs');
    const clientProposal = await request(`/api/projects/${project.data.project.id}/proposals`, 'POST', { bidAmount:200, deliveryDays:4, coverLetter:'I can do this' }, clientToken);
    assert.equal(clientProposal.status, 403, 'client must not submit freelancer proposals');
    const freelancerProjectFeed = await request('/api/projects?status=open', 'GET', undefined, freelancerReg.data.token);
    assert.equal(freelancerProjectFeed.status, 200, 'freelancer should be able to browse public open projects');
    const publicProject = freelancerProjectFeed.data.projects.find((item) => item.id === project.data.project.id);
    assert.ok(publicProject, 'client-created open project should appear in the freelancer public feed');
    assert.equal(Object.hasOwn(publicProject, 'clientId'), false, 'public freelancer feed must not expose internal client IDs');
    assert.equal(Object.hasOwn(publicProject, 'escrowFunded'), false, 'public freelancer feed must not expose internal escrow fields');
    const freelancerProposal = await request(`/api/projects/${project.data.project.id}/proposals`, 'POST', { bidAmount:200, deliveryDays:4, coverLetter:'I can do this' }, freelancerReg.data.token);
    assert.equal(freelancerProposal.status, 201, 'freelancer should submit proposal');
    const clientProjectProposals = await request(`/api/projects/${project.data.project.id}/proposals`, 'GET', undefined, clientToken);
    assert.equal(clientProjectProposals.status, 200, 'project owner can review proposals on their project');
    assert.ok(clientProjectProposals.data.proposals.some((item) => item.id === freelancerProposal.data.proposal.id), 'client should see the submitted freelancer proposal');
    const freelancerCannotReadProposals = await request(`/api/projects/${project.data.project.id}/proposals`, 'GET', undefined, freelancerReg.data.token);
    assert.equal(freelancerCannotReadProposals.status, 403, 'proposal review endpoint is restricted to project owners and admins');
    const strangerMessages = await request(`/api/projects/${project.data.project.id}/messages`, 'GET', undefined, freelancerReg.data.token);
    assert.equal(strangerMessages.status, 403, 'unselected freelancer must not read project messages');
    const publicFreelancers = await request('/api/freelancers', 'GET');
    assert.equal(publicFreelancers.status, 200, 'completed freelancer profiles should be public to clients');
    assert.ok(publicFreelancers.data.freelancers.some((f) => f.userId === freelancerReg.data.user.id), 'saved freelancer profile should be visible to clients');
    assert.equal(publicFreelancers.data.freelancers.find((f) => f.userId === freelancerReg.data.user.id).avatar, photoDataUrl, 'uploaded photo should be visible to clients');
    const offer = await request('/api/offers', 'POST', { freelancerUserId: freelancerReg.data.user.id, title: 'Test offer', details: 'Please build a landing page', budget: 120 }, clientToken);
    assert.equal(offer.status, 201, 'client should be able to send an offer to a completed freelancer');
    const freelancerOffers = await request('/api/offers', 'GET', undefined, freelancerReg.data.token);
    assert.ok(freelancerOffers.data.offers.some((o) => o.id === offer.data.offer.id), 'freelancer should see client offers');
    const noFakePortfolio = await request('/api/freelancer/portfolio', 'GET', undefined, freelancerReg.data.token);
    assert.equal(noFakePortfolio.status, 200, 'freelancer can read own portfolio');
    assert.equal(noFakePortfolio.data.projects.length, 0, 'portfolio starts empty and must not invent projects');
    const portfolioProject = await request('/api/freelancer/portfolio', 'POST', { title:'Actual portfolio sample', category:'Web design', description:'Work completed by the freelancer', link:'' }, freelancerReg.data.token);
    assert.equal(portfolioProject.status, 201, 'freelancer can add their own portfolio project');
    const publicPortfolio = await request(`/api/freelancers/${freelancerReg.data.user.id}/portfolio`);
    assert.equal(publicPortfolio.status, 200, 'client can read a freelancer portfolio');
    assert.ok(publicPortfolio.data.projects.some((p) => p.id === portfolioProject.data.project.id), 'saved portfolio project should be visible to clients');
    const quote = await request(`/api/offers/${offer.data.offer.id}/submit-offer`, 'POST', { amount: 100, deliveryDays: 5, message: 'I can complete this request' }, freelancerReg.data.token);
    assert.equal(quote.status, 200, 'freelancer submits an offer in response to the client request');
    assert.equal(quote.data.offer.status, 'offered');
    const clientAcceptsQuote = await request(`/api/offers/${offer.data.offer.id}`, 'PATCH', { status:'accepted' }, clientToken);
    assert.equal(clientAcceptsQuote.status, 200, 'client can accept freelancer quote');
    const freelancerCannotAcceptForClient = await request(`/api/offers/${offer.data.offer.id}`, 'PATCH', { status:'accepted' }, freelancerReg.data.token);
    assert.equal(freelancerCannotAcceptForClient.status, 403, 'freelancer cannot decide on behalf of client');
    const clientMessage = await request('/api/messages', 'POST', { toId: freelancerReg.data.user.id, message: 'Hello from client' }, clientToken);
    assert.equal(clientMessage.status, 201, 'client should be able to message freelancer');
    const freelancerMessage = await request('/api/messages', 'POST', { toId: reg.data.user.id, message: 'Hello from freelancer' }, freelancerReg.data.token);
    assert.equal(freelancerMessage.status, 201, 'freelancer should be able to reply to client');
    const thread = await request(`/api/messages?with=${encodeURIComponent(freelancerReg.data.user.id)}`, 'GET', undefined, clientToken);
    assert.equal(thread.status, 200, 'client should be able to load the direct conversation');
    assert.equal(thread.data.messages.length, 2, 'both sides should see the same conversation messages');
    const contacts = await request('/api/conversations', 'GET', undefined, freelancerReg.data.token);
    assert.ok(contacts.data.contacts.some((c) => c.id === reg.data.user.id), 'conversation should appear in freelancer contacts');
    const strangersCannotRead = await request(`/api/messages?with=${encodeURIComponent(reg.data.user.id)}`, 'GET', undefined, (await request('/api/auth/register', 'POST', { name:'Another Freelancer', email:'another-freelancer@example.com', role:'freelancer', password:'safe-pass-987' })).data.token);
    assert.equal(strangersCannotRead.status, 200, 'a freelancer may open a blank thread for an available project');
    assert.equal(strangersCannotRead.data.messages.length, 0, 'unrelated users must never see another pair’s private messages');
    const transactions = await request('/api/transactions', 'GET', undefined, clientToken);
    assert.equal(transactions.status, 403, 'transactions must be admin-only');
    const configChange = await request('/api/payments/config', 'PUT', { platformCommissionPercent:99 }, clientToken);
    assert.equal(configChange.status, 403, 'payment configuration must be admin-only');
    const me = await request('/api/auth/me', 'GET', undefined, clientToken);
    assert.equal(me.status, 200, 'session token should authenticate current user');
    const logout = await request('/api/auth/logout', 'POST', undefined, clientToken);
    assert.equal(logout.status, 200);
    const afterLogout = await request('/api/auth/me', 'GET', undefined, clientToken);
    assert.equal(afterLogout.status, 401, 'logout should invalidate session');

    // Ensure an unreadable existing DB is never replaced by an empty "fresh" database.
    if (child && child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000);
        child.once('close', () => { clearTimeout(timer); resolve(); });
        child.kill();
      });
    }
    const corruptContents = '{"preserve_this_file": true';
    fs.writeFileSync(databaseFile, corruptContents, 'utf8');
    const brokenDbChild = spawn(process.execPath, ['server.js'], {
      cwd: tempDir,
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), DATA_DIR: path.join(tempDir, 'data') },
      stdio: 'ignore'
    });
    const brokenDbExitCode = await new Promise((resolve) => {
      if (brokenDbChild.exitCode !== null) { resolve(brokenDbChild.exitCode); return; }
      const timer = setTimeout(() => { brokenDbChild.kill(); resolve(null); }, 5000);
      brokenDbChild.once('exit', (code) => { clearTimeout(timer); resolve(code); });
    });
    child = brokenDbChild;
    assert.notEqual(brokenDbExitCode, 0, 'server must refuse to start with an unreadable existing database');
    assert.equal(fs.readFileSync(databaseFile, 'utf8'), corruptContents, 'the existing unreadable database file must remain untouched');

    console.log('Tests passed: authentication/security, clean empty install, safe database writes, community posts/images/groups, profile visibility, client offers, two-way private chat, conversation contacts, project authorization, admin-only finance, logout, and database corruption protection.');
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    // On Windows, the child server may briefly keep its working directory
    // open after kill(). Wait for the process to fully close before cleanup.
    if (child) {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      if (child.exitCode === null && child.signalCode === null) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 5000);
          child.once('close', () => { clearTimeout(timer); resolve(); });
        });
      }
    }

    // Windows can release process/file handles asynchronously; retry cleanup.
    let cleanupError;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
        cleanupError = undefined;
        break;
      } catch (err) {
        cleanupError = err;
        if (!['EPERM', 'EBUSY', 'ENOTEMPTY', 'EACCES'].includes(err?.code)) throw err;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    if (cleanupError) throw cleanupError;
  }
})();
