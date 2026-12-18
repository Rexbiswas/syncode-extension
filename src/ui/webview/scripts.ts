export function getWebviewScript(): string {
	return `
(function () {
	const vscode = acquireVsCodeApi();
	const root = document.getElementById('app');
	const logoUri = root ? root.getAttribute('data-logo-uri') || '' : '';

	let currentState = {
		loading: true,
		submitting: false,
		authTab: 'login',
		error: null,
		fieldErrors: {},
		successMessage: null,
		registerDraft: { username: '', email: '', displayName: '' },
		loginDraft: { identifier: '' },
		forgotEmail: '',
		snapshot: null
	};

	function el(tag, className, text) {
		const node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		if (text !== undefined && text !== null) {
			node.textContent = String(text);
		}
		return node;
	}

	function initialsFrom(name) {
		const parts = String(name || '').trim().split(/\\s+/).filter(Boolean);
		if (parts.length === 0) { return 'U'; }
		if (parts.length === 1) { return parts[0].slice(0, 2).toUpperCase(); }
		return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
	}

	function post(type, payload) {
		vscode.postMessage(payload ? { type: type, payload: payload } : { type: type });
	}

	function renderHeader(snapshot) {
		const header = el('header', 'sc-header');
		const brand = el('div', 'sc-brand');

		if (logoUri) {
			const img = document.createElement('img');
			img.src = logoUri;
			img.alt = 'Syncode Logo';
			img.className = 'sc-logo';
			brand.appendChild(img);
		}

		const titles = el('div', 'sc-title-group');
		titles.appendChild(el('h1', 'sc-title', 'Syncode'));
		const sub = snapshot && snapshot.user ? '@' + snapshot.user.username : 'Collaborative Coding';
		titles.appendChild(el('span', 'sc-subtitle', sub));
		brand.appendChild(titles);

		const rightActions = el('div', 'sc-actions-row');
		const settingsBtn = el('button', 'sc-icon-btn', 'Settings');
		settingsBtn.type = 'button';
		settingsBtn.setAttribute('aria-label', 'Open Syncode Settings');
		settingsBtn.addEventListener('click', function () {
			post('openSettings');
		});
		rightActions.appendChild(settingsBtn);

		if (snapshot && snapshot.user) {
			const logoutBtn = el('button', 'sc-icon-btn', 'Sign Out');
			logoutBtn.type = 'button';
			logoutBtn.setAttribute('aria-label', 'Sign Out');
			logoutBtn.addEventListener('click', function () {
				post('logout');
			});
			rightActions.appendChild(logoutBtn);
		}

		header.appendChild(brand);
		header.appendChild(rightActions);
		return header;
	}

	function renderErrorBanner() {
		const msg = currentState.error || (currentState.snapshot && currentState.snapshot.lastError);
		if (!msg) {
			return null;
		}
		const banner = el('div', 'sc-error-banner');
		banner.setAttribute('role', 'alert');
		banner.appendChild(el('span', '', msg));
		const dismiss = el('button', 'sc-link-btn', 'Dismiss');
		dismiss.type = 'button';
		dismiss.addEventListener('click', function () {
			currentState.error = null;
			if (currentState.snapshot) {
				currentState.snapshot.lastError = undefined;
			}
			render();
		});
		banner.appendChild(dismiss);
		return banner;
	}

	function createInputField(id, labelText, type, placeholder, fieldName, initialValue) {
		const wrap = el('div', 'sc-field');
		const label = el('label', 'sc-label', labelText);
		label.setAttribute('for', id);
		const input = document.createElement('input');
		input.id = id;
		input.type = type;
		input.className = 'sc-input';
		input.placeholder = placeholder;
		input.required = true;
		if (initialValue) {
			input.value = initialValue;
		}
		const fieldError = fieldName ? currentState.fieldErrors[fieldName] : undefined;
		if (fieldError) {
			input.className += ' sc-input-error';
		}
		wrap.appendChild(label);
		wrap.appendChild(input);
		if (fieldError) {
			wrap.appendChild(el('div', 'sc-field-error', fieldError));
		}
		return { wrap: wrap, input: input };
	}

	function validateRegisterClient(data) {
		const errors = {};
		const username = data.username.trim();
		const email = data.email.trim();
		const displayName = data.displayName.trim();
		const password = data.password;

		if (username.length < 3 || username.length > 32) {
			errors.username = 'Username must be between 3 and 32 characters.';
		} else if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
			errors.username = 'Username may only contain letters, numbers, underscores, and hyphens.';
		}

		if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
			errors.email = 'Please provide a valid email address.';
		}

		if (!displayName) {
			errors.displayName = 'Display name is required.';
		} else if (displayName.length > 60) {
			errors.displayName = 'Display name must be 60 characters or fewer.';
		}

		if (password.length < 8) {
			errors.password = 'Password must be at least 8 characters long.';
		} else if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
			errors.password = 'Password must include uppercase, lowercase, and a number.';
		}

		return errors;
	}

	function renderConnectionBanner(snapshot) {
		const status = snapshot.connectionStatus || 'checking';
		let bannerClass = 'sc-status-banner';
		let dotClass = 'sc-status-dot sc-dot-idle';
		let label = 'Checking backend health...';

		if (status === 'authenticated') {
			bannerClass = 'sc-status-banner sc-status-banner-connected';
			dotClass = 'sc-status-dot sc-dot-online';
			label = 'Connected & Authenticated';
		} else if (status === 'operational') {
			bannerClass = 'sc-status-banner sc-status-banner-connected';
			dotClass = 'sc-status-dot sc-dot-online';
			label = 'Backend & Database Operational';
		} else if (status === 'database-unavailable') {
			bannerClass = 'sc-status-banner sc-status-banner-offline';
			dotClass = 'sc-status-dot sc-dot-idle';
			label = 'Database Unavailable (503)';
		} else if (status === 'backend-unreachable') {
			bannerClass = 'sc-status-banner sc-status-banner-offline';
			dotClass = 'sc-status-dot sc-dot-offline';
			label = 'Backend Unreachable';
		} else if (status === 'session-expired') {
			bannerClass = 'sc-status-banner sc-status-banner-offline';
			dotClass = 'sc-status-dot sc-dot-idle';
			label = 'Session Expired — Sign In Again';
		} else if (status === 'room-api-unavailable') {
			bannerClass = 'sc-status-banner sc-status-banner-offline';
			dotClass = 'sc-status-dot sc-dot-idle';
			label = 'Room API Unavailable';
		}

		const wrapper = el('div', bannerClass);
		const left = el('div', 'sc-participant-info');
		const topRow = el('div', 'sc-brand');
		topRow.appendChild(el('span', dotClass));
		topRow.appendChild(el('span', '', label));
		left.appendChild(topRow);

		const subText = snapshot.lastHealthCheckAt
			? 'Last check: ' + new Date(snapshot.lastHealthCheckAt).toLocaleTimeString()
			: snapshot.apiBaseUrl;
		left.appendChild(el('span', 'sc-participant-sub', subText));

		const actions = el('div', 'sc-actions-row');
		const isUnhealthy =
			status === 'backend-unreachable' ||
			status === 'database-unavailable' ||
			status === 'room-api-unavailable';
		const actionBtn = el('button', 'sc-link-btn', isUnhealthy ? 'Retry' : 'Refresh');
		actionBtn.type = 'button';
		actionBtn.addEventListener('click', function () {
			post(isUnhealthy ? 'retryConnection' : 'checkHealth');
		});
		actions.appendChild(actionBtn);

		wrapper.appendChild(left);
		wrapper.appendChild(actions);
		return wrapper;
	}

	function renderAuthView() {
		const fragment = document.createDocumentFragment();
		const card = el('section', 'sc-card');

		if (currentState.authTab === 'forgot') {
			const headerRow = el('div', 'sc-brand');
			if (logoUri) {
				const img = document.createElement('img');
				img.src = logoUri;
				img.alt = 'Syncode Logo';
				img.className = 'sc-logo';
				headerRow.appendChild(img);
			}
			headerRow.appendChild(el('h2', 'sc-welcome-title', 'Forgot your password?'));
			card.appendChild(headerRow);

			card.appendChild(
				el(
					'p',
					'sc-welcome-desc',
					"Enter your registered email address and we'll send you a password reset link."
				)
			);

			if (currentState.successMessage) {
				card.appendChild(el('div', 'sc-success-banner', currentState.successMessage));
			}

			const form = el('form', 'sc-form');
			const emailField = createInputField(
				'sc-forgot-email',
				'Email Address',
				'email',
				'user@example.com',
				'email',
				currentState.forgotEmail
			);
			form.appendChild(emailField.wrap);

			const submit = el(
				'button',
				'sc-btn sc-btn-primary',
				currentState.submitting ? 'Sending Reset Link...' : 'Send Reset Link'
			);
			submit.type = 'submit';
			submit.disabled = currentState.submitting;
			form.appendChild(submit);

			form.addEventListener('submit', function (e) {
				e.preventDefault();
				const emailVal = emailField.input.value.trim();
				currentState.forgotEmail = emailVal;
				if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(emailVal)) {
					currentState.fieldErrors = { email: 'Please enter a valid email address.' };
					currentState.error = 'Please fix the highlighted field.';
					render();
					return;
				}
				currentState.submitting = true;
				currentState.error = null;
				currentState.fieldErrors = {};
				currentState.successMessage = null;
				render();
				post('forgotPassword', { email: emailVal });
			});

			card.appendChild(form);

			const backLink = el('button', 'sc-link-accent', 'Back to Login');
			backLink.type = 'button';
			backLink.addEventListener('click', function () {
				currentState.authTab = 'login';
				currentState.error = null;
				currentState.fieldErrors = {};
				currentState.successMessage = null;
				render();
			});
			card.appendChild(backLink);

			fragment.appendChild(card);
			return fragment;
		}

		const tabs = el('div', 'sc-tabs');

		const loginTab = el('button', currentState.authTab === 'login' ? 'sc-tab sc-tab-active' : 'sc-tab', 'Sign In');
		loginTab.type = 'button';
		loginTab.addEventListener('click', function () {
			currentState.authTab = 'login';
			currentState.error = null;
			currentState.fieldErrors = {};
			currentState.successMessage = null;
			render();
		});

		const regTab = el('button', currentState.authTab === 'register' ? 'sc-tab sc-tab-active' : 'sc-tab', 'Register');
		regTab.type = 'button';
		regTab.addEventListener('click', function () {
			currentState.authTab = 'register';
			currentState.error = null;
			currentState.fieldErrors = {};
			currentState.successMessage = null;
			render();
		});

		tabs.appendChild(loginTab);
		tabs.appendChild(regTab);
		card.appendChild(tabs);

		const form = el('form', 'sc-form');
		if (currentState.authTab === 'login') {
			const identifier = createInputField(
				'sc-login-id',
				'Username or Email',
				'text',
				'alex_dev or alex@example.com',
				'identifier',
				currentState.loginDraft.identifier
			);
			const password = createInputField(
				'sc-login-pw',
				'Password',
				'password',
				'Enter your password',
				'password',
				''
			);
			form.appendChild(identifier.wrap);
			form.appendChild(password.wrap);

			const forgotBtn = el('button', 'sc-link-accent', 'Forgot password?');
			forgotBtn.type = 'button';
			forgotBtn.addEventListener('click', function () {
				currentState.loginDraft.identifier = identifier.input.value;
				currentState.authTab = 'forgot';
				currentState.error = null;
				currentState.fieldErrors = {};
				currentState.successMessage = null;
				render();
			});
			form.appendChild(forgotBtn);

			const submit = el('button', 'sc-btn sc-btn-primary', currentState.submitting ? 'Signing In...' : 'Sign In');
			submit.type = 'submit';
			submit.disabled = currentState.submitting;
			form.appendChild(submit);

			form.addEventListener('submit', function (e) {
				e.preventDefault();
				currentState.loginDraft.identifier = identifier.input.value;
				currentState.submitting = true;
				currentState.error = null;
				currentState.fieldErrors = {};
				render();
				post('login', {
					identifier: identifier.input.value,
					password: password.input.value
				});
			});
		} else {
			const username = createInputField(
				'sc-reg-user',
				'Username (3-32 chars: letters, numbers, _, -)',
				'text',
				'alex_dev',
				'username',
				currentState.registerDraft.username
			);
			const email = createInputField(
				'sc-reg-email',
				'Email',
				'email',
				'alex@example.com',
				'email',
				currentState.registerDraft.email
			);
			const displayName = createInputField(
				'sc-reg-name',
				'Display Name',
				'text',
				'Alex Rivera',
				'displayName',
				currentState.registerDraft.displayName
			);
			const password = createInputField(
				'sc-reg-pw',
				'Password (8+ chars, upper, lower, number)',
				'password',
				'Create a strong password',
				'password',
				''
			);
			form.appendChild(username.wrap);
			form.appendChild(email.wrap);
			form.appendChild(displayName.wrap);
			form.appendChild(password.wrap);

			const submit = el('button', 'sc-btn sc-btn-primary', currentState.submitting ? 'Creating Account...' : 'Create Account');
			submit.type = 'submit';
			submit.disabled = currentState.submitting;
			form.appendChild(submit);

			form.addEventListener('submit', function (e) {
				e.preventDefault();
				const payload = {
					username: username.input.value.trim(),
					email: email.input.value.trim(),
					displayName: displayName.input.value.trim(),
					password: password.input.value
				};
				currentState.registerDraft = {
					username: payload.username,
					email: payload.email,
					displayName: payload.displayName
				};

				const clientErrors = validateRegisterClient(payload);
				if (Object.keys(clientErrors).length > 0) {
					currentState.fieldErrors = clientErrors;
					currentState.error = 'Please fix the highlighted registration fields.';
					render();
					return;
				}

				currentState.submitting = true;
				currentState.error = null;
				currentState.fieldErrors = {};
				render();
				post('register', payload);
			});
		}

		card.appendChild(form);
		fragment.appendChild(card);
		return fragment;
	}

	function renderHome(snapshot) {
		const fragment = document.createDocumentFragment();

		const welcomeCard = el('section', 'sc-card');
		welcomeCard.appendChild(el('h2', 'sc-welcome-title', 'Welcome, ' + snapshot.user.displayName));
		welcomeCard.appendChild(
			el('p', 'sc-welcome-desc', 'Signed in as @' + snapshot.user.username + '. Create a room or join with a code or invitation.')
		);

		const actions = el('div', 'sc-actions');
		const createBtn = el('button', 'sc-btn sc-btn-primary', 'Create Room');
		createBtn.type = 'button';
		createBtn.addEventListener('click', function () {
			post('createRoom');
		});

		const joinBtn = el('button', 'sc-btn sc-btn-secondary', 'Join Room / Accept Invite');
		joinBtn.type = 'button';
		joinBtn.addEventListener('click', function () {
			post('joinRoom');
		});

		actions.appendChild(createBtn);
		actions.appendChild(joinBtn);
		welcomeCard.appendChild(actions);
		fragment.appendChild(welcomeCard);

		const roomsCard = el('section', 'sc-card');
		const sectionHeader = el('div', 'sc-section-header');
		sectionHeader.appendChild(el('h3', 'sc-section-title', 'Your Rooms'));

		const refreshBtn = el('button', 'sc-link-btn', 'Refresh');
		refreshBtn.type = 'button';
		refreshBtn.addEventListener('click', function () {
			post('refreshRooms');
		});
		sectionHeader.appendChild(refreshBtn);
		roomsCard.appendChild(sectionHeader);

		if (!snapshot.myRooms || snapshot.myRooms.length === 0) {
			roomsCard.appendChild(
				el('div', 'sc-empty', 'You have not created or joined any rooms yet.')
			);
		} else {
			const list = el('div', 'sc-list');
			snapshot.myRooms.forEach(function (room) {
				const item = el('button', 'sc-recent-item');
				item.type = 'button';
				item.addEventListener('click', function () {
					post('openRoom', { roomId: room.id });
				});

				const info = el('div', 'sc-participant-info');
				info.appendChild(el('span', 'sc-participant-name', room.name));
				info.appendChild(el('span', 'sc-participant-sub', room.roomCode + ' • ' + room.memberCount + ' member(s)'));

				const badge = el('span', 'sc-badge sc-badge-accent', room.currentRole);
				item.appendChild(info);
				item.appendChild(badge);
				list.appendChild(item);
			});
			roomsCard.appendChild(list);
		}

		fragment.appendChild(roomsCard);
		return fragment;
	}

	function renderActiveRoom(snapshot) {
		const room = snapshot.activeRoom;
		const members = snapshot.members || [];
		const fragment = document.createDocumentFragment();

		const roomCard = el('section', 'sc-card');
		const roomTop = el('div', 'sc-section-header');
		roomTop.appendChild(el('h3', 'sc-section-title', 'Active Room'));
		roomTop.appendChild(el('span', 'sc-badge sc-badge-accent', room.currentRole));
		roomCard.appendChild(roomTop);

		const meta = el('div', 'sc-room-meta');
		meta.appendChild(el('h2', 'sc-room-name', room.name));
		if (room.description) {
			meta.appendChild(el('p', 'sc-welcome-desc', room.description));
		}

		const idRow = el('div', 'sc-room-id-row');
		idRow.appendChild(el('span', 'sc-room-id', room.roomCode));
		const copyBtn = el('button', 'sc-btn sc-btn-secondary sc-btn-sm', 'Copy');
		copyBtn.type = 'button';
		copyBtn.addEventListener('click', function () {
			post('copyRoomCode', { roomCode: room.roomCode });
		});
		idRow.appendChild(copyBtn);
		meta.appendChild(idRow);

		const roomActions = el('div', 'sc-actions-row');
		const infoBtn = el('button', 'sc-btn sc-btn-secondary sc-btn-sm', 'Room Info');
		infoBtn.type = 'button';
		infoBtn.addEventListener('click', function () {
			post('showRoomInfo');
		});
		roomActions.appendChild(infoBtn);

		if (room.currentRole === 'OWNER') {
			const inviteBtn = el('button', 'sc-btn sc-btn-primary sc-btn-sm', 'Invite');
			inviteBtn.type = 'button';
			inviteBtn.addEventListener('click', function () {
				post('createInvitation');
			});
			roomActions.appendChild(inviteBtn);
		}
		meta.appendChild(roomActions);
		roomCard.appendChild(meta);
		fragment.appendChild(roomCard);

		const membersCard = el('section', 'sc-card');
		const mHeader = el('div', 'sc-section-header');
		mHeader.appendChild(el('h3', 'sc-section-title', 'Members (' + members.length + ')'));
		mHeader.appendChild(el('span', 'sc-badge', room.visibility));
		membersCard.appendChild(mHeader);

		const mList = el('div', 'sc-list');
		members.forEach(function (m) {
			const row = el('div', 'sc-participant');
			const left = el('div', 'sc-participant-left');

			const avatar = el('div', m.isCurrentUser ? 'sc-avatar' : 'sc-avatar sc-avatar-mock', initialsFrom(m.displayName));
			avatar.appendChild(el('span', 'sc-avatar-dot sc-dot-online'));

			const pInfo = el('div', 'sc-participant-info');
			pInfo.appendChild(el('span', 'sc-participant-name', m.displayName));
			pInfo.appendChild(el('span', 'sc-participant-sub', '@' + m.username));

			left.appendChild(avatar);
			left.appendChild(pInfo);

			const tags = el('div', 'sc-participant-tags');
			tags.appendChild(el('span', 'sc-badge', m.role));
			if (m.isCurrentUser) {
				tags.appendChild(el('span', 'sc-badge sc-badge-local', 'You'));
			}

			if (room.currentRole === 'OWNER' && !m.isCurrentUser && m.role !== 'OWNER') {
				const nextRole = m.role === 'EDITOR' ? 'VIEWER' : 'EDITOR';
				const roleBtn = el('button', 'sc-link-btn', nextRole === 'EDITOR' ? 'Make Editor' : 'Make Viewer');
				roleBtn.type = 'button';
				roleBtn.addEventListener('click', function () {
					post('updateMemberRole', { userId: m.userId, role: nextRole });
				});
				tags.appendChild(roleBtn);

				const removeBtn = el('button', 'sc-link-btn', 'Remove');
				removeBtn.type = 'button';
				removeBtn.addEventListener('click', function () {
					post('removeMember', { userId: m.userId });
				});
				tags.appendChild(removeBtn);
			}

			row.appendChild(left);
			row.appendChild(tags);
			mList.appendChild(row);
		});
		membersCard.appendChild(mList);
		fragment.appendChild(membersCard);

		if (room.currentRole === 'OWNER') {
			const deleteBtn = el('button', 'sc-btn sc-btn-danger', 'Delete Room');
			deleteBtn.type = 'button';
			deleteBtn.addEventListener('click', function () {
				post('deleteRoom');
			});
			fragment.appendChild(deleteBtn);
		} else {
			const leaveBtn = el('button', 'sc-btn sc-btn-danger', 'Leave Room');
			leaveBtn.type = 'button';
			leaveBtn.addEventListener('click', function () {
				post('leaveRoom');
			});
			fragment.appendChild(leaveBtn);
		}

		return fragment;
	}

	function render() {
		if (!root) {
			return;
		}
		root.innerHTML = '';

		const container = el('div', 'sc-container');
		container.appendChild(renderHeader(currentState.snapshot));

		const errBanner = renderErrorBanner();
		if (errBanner) {
			container.appendChild(errBanner);
		}

		if (currentState.loading || !currentState.snapshot) {
			container.appendChild(el('div', 'sc-loading', 'Connecting to Syncode...'));
		} else {
			container.appendChild(renderConnectionBanner(currentState.snapshot));
			if (!currentState.snapshot.user) {
				container.appendChild(renderAuthView());
			} else if (currentState.snapshot.activeRoom) {
				container.appendChild(renderActiveRoom(currentState.snapshot));
			} else {
				container.appendChild(renderHome(currentState.snapshot));
			}
		}

		root.appendChild(container);
	}

	window.addEventListener('message', function (event) {
		const message = event.data;
		if (!message || typeof message.type !== 'string') {
			return;
		}
		if (message.type === 'stateUpdate') {
			currentState.loading = false;
			currentState.submitting = false;
			currentState.snapshot = message.payload;
			render();
		} else if (message.type === 'forgotPasswordSuccess') {
			currentState.loading = false;
			currentState.submitting = false;
			currentState.error = null;
			currentState.fieldErrors = {};
			currentState.successMessage = typeof message.payload === 'string' ? message.payload : 'Reset instructions sent.';
			render();
		} else if (message.type === 'error') {
			currentState.loading = false;
			currentState.submitting = false;
			if (message.payload && typeof message.payload === 'object') {
				currentState.error = typeof message.payload.message === 'string' ? message.payload.message : 'An unexpected UI error occurred.';
				const mapped = {};
				if (Array.isArray(message.payload.fieldErrors)) {
					message.payload.fieldErrors.forEach(function (fe) {
						if (fe && fe.field && fe.message && !mapped[fe.field]) {
							mapped[fe.field] = fe.message;
						}
					});
				}
				currentState.fieldErrors = mapped;
			} else {
				currentState.error = typeof message.payload === 'string' ? message.payload : 'An unexpected UI error occurred.';
				currentState.fieldErrors = {};
			}
			render();
		}
	});

	render();
	post('ready');
})();
`;
}
