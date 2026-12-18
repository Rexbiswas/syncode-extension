export function getWebviewScript(): string {
	return `
(function () {
	const vscode = acquireVsCodeApi();
	const root = document.getElementById('app');
	const logoUri = root ? root.getAttribute('data-logo-uri') || '' : '';

	let currentState = {
		loading: true,
		error: null,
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

	function post(type, payload) {
		vscode.postMessage(payload ? { type: type, payload: payload } : { type: type });
	}

	function renderHeader() {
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
		titles.appendChild(el('span', 'sc-subtitle', 'Phase 1 • Local Preview'));
		brand.appendChild(titles);

		const settingsBtn = el('button', 'sc-icon-btn', 'Settings');
		settingsBtn.type = 'button';
		settingsBtn.setAttribute('aria-label', 'Open Syncode Settings');
		settingsBtn.addEventListener('click', function () {
			post('openSettings');
		});

		header.appendChild(brand);
		header.appendChild(settingsBtn);
		return header;
	}

	function renderErrorBanner() {
		if (!currentState.error) {
			return null;
		}
		const banner = el('div', 'sc-error-banner');
		banner.setAttribute('role', 'alert');
		banner.appendChild(el('span', '', currentState.error));
		const dismiss = el('button', 'sc-link-btn', 'Dismiss');
		dismiss.type = 'button';
		dismiss.addEventListener('click', function () {
			currentState.error = null;
			render();
		});
		banner.appendChild(dismiss);
		return banner;
	}

	function renderHome(snapshot) {
		const fragment = document.createDocumentFragment();

		const welcomeCard = el('section', 'sc-card');
		welcomeCard.appendChild(el('h2', 'sc-welcome-title', 'Welcome, ' + snapshot.localDisplayName));
		welcomeCard.appendChild(
			el(
				'p',
				'sc-welcome-desc',
				'Real-time collaborative coding for VS Code. Start a local preview room or test the join flow before Phase 2 backend sync.'
			)
		);

		const actions = el('div', 'sc-actions');
		const createBtn = el('button', 'sc-btn sc-btn-primary', 'Create Room');
		createBtn.type = 'button';
		createBtn.addEventListener('click', function () {
			post('createRoom');
		});

		const joinBtn = el('button', 'sc-btn sc-btn-secondary', 'Join Room');
		joinBtn.type = 'button';
		joinBtn.addEventListener('click', function () {
			post('joinRoom');
		});

		actions.appendChild(createBtn);
		actions.appendChild(joinBtn);
		welcomeCard.appendChild(actions);
		fragment.appendChild(welcomeCard);

		const recentCard = el('section', 'sc-card');
		const sectionHeader = el('div', 'sc-section-header');
		sectionHeader.appendChild(el('h3', 'sc-section-title', 'Recent Rooms'));

		if (snapshot.recentRooms && snapshot.recentRooms.length > 0) {
			const clearBtn = el('button', 'sc-link-btn', 'Clear');
			clearBtn.type = 'button';
			clearBtn.setAttribute('aria-label', 'Clear recent rooms');
			clearBtn.addEventListener('click', function () {
				post('clearRecentRooms');
			});
			sectionHeader.appendChild(clearBtn);
		}
		recentCard.appendChild(sectionHeader);

		if (!snapshot.recentRooms || snapshot.recentRooms.length === 0) {
			recentCard.appendChild(
				el('div', 'sc-empty', 'No recent preview rooms yet. Create or join a room to get started.')
			);
		} else {
			const list = el('div', 'sc-list');
			snapshot.recentRooms.forEach(function (room) {
				const item = el('button', 'sc-recent-item');
				item.type = 'button';
				item.setAttribute('aria-label', 'Reopen preview room ' + room.name);
				item.addEventListener('click', function () {
					post('joinRecentRoom', { roomId: room.id });
				});

				const info = el('div', 'sc-participant-info');
				info.appendChild(el('span', 'sc-participant-name', room.name));
				info.appendChild(el('span', 'sc-participant-sub', room.id + ' • ' + room.role));

				const badge = el('span', 'sc-badge sc-badge-mock', 'Mock');
				item.appendChild(info);
				item.appendChild(badge);
				list.appendChild(item);
			});
			recentCard.appendChild(list);
		}

		fragment.appendChild(recentCard);
		return fragment;
	}

	function renderActiveRoom(room) {
		const fragment = document.createDocumentFragment();

		const connBanner = el('div', 'sc-status-banner');
		const connLeft = el('div', 'sc-brand');
		connLeft.appendChild(el('span', 'sc-status-dot sc-dot-mock'));
		connLeft.appendChild(el('span', '', 'Local Preview Mode (Not Connected to Server)'));
		connBanner.appendChild(connLeft);
		fragment.appendChild(connBanner);

		const roomCard = el('section', 'sc-card');
		const roomTop = el('div', 'sc-section-header');
		roomTop.appendChild(el('h3', 'sc-section-title', 'Active Room'));
		roomTop.appendChild(
			el(
				'span',
				'sc-badge sc-badge-accent',
				room.status === 'mock-active' ? 'Host (Mock)' : 'Guest (Mock)'
			)
		);
		roomCard.appendChild(roomTop);

		const meta = el('div', 'sc-room-meta');
		meta.appendChild(el('h2', 'sc-room-name', room.name));
		if (room.description) {
			meta.appendChild(el('p', 'sc-welcome-desc', room.description));
		}

		const idRow = el('div', 'sc-room-id-row');
		idRow.appendChild(el('span', 'sc-room-id', room.id));
		const copyBtn = el('button', 'sc-btn sc-btn-secondary sc-btn-sm', 'Copy');
		copyBtn.type = 'button';
		copyBtn.setAttribute('aria-label', 'Copy Room ID');
		copyBtn.addEventListener('click', function () {
			post('copyRoomId', { roomId: room.id });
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
		meta.appendChild(roomActions);

		roomCard.appendChild(meta);
		fragment.appendChild(roomCard);

		const participantsCard = el('section', 'sc-card');
		const pHeader = el('div', 'sc-section-header');
		pHeader.appendChild(el('h3', 'sc-section-title', 'Participants (' + room.participants.length + ')'));
		pHeader.appendChild(el('span', 'sc-badge sc-badge-mock', 'Mock List'));
		participantsCard.appendChild(pHeader);

		const pList = el('div', 'sc-list');
		room.participants.forEach(function (p) {
			const row = el('div', 'sc-participant');
			const left = el('div', 'sc-participant-left');

			const avatar = el('div', p.isLocalUser ? 'sc-avatar' : 'sc-avatar sc-avatar-mock', p.initials);
			const dotClass =
				p.presence === 'online'
					? 'sc-dot-online'
					: p.presence === 'idle'
						? 'sc-dot-idle'
						: 'sc-dot-offline';
			avatar.appendChild(el('span', 'sc-avatar-dot ' + dotClass));

			const pInfo = el('div', 'sc-participant-info');
			pInfo.appendChild(el('span', 'sc-participant-name', p.displayName));
			const subText = p.activeFile ? 'Viewing ' + p.activeFile : p.role.toUpperCase();
			pInfo.appendChild(el('span', 'sc-participant-sub', subText));

			left.appendChild(avatar);
			left.appendChild(pInfo);

			const tags = el('div', 'sc-participant-tags');
			tags.appendChild(el('span', 'sc-badge', p.role));
			if (p.isLocalUser) {
				tags.appendChild(el('span', 'sc-badge sc-badge-local', 'You'));
			} else if (p.isMock) {
				tags.appendChild(el('span', 'sc-badge sc-badge-mock', 'Mock'));
			}

			row.appendChild(left);
			row.appendChild(tags);
			pList.appendChild(row);
		});
		participantsCard.appendChild(pList);
		fragment.appendChild(participantsCard);

		const wsCard = el('section', 'sc-card');
		const wsHeader = el('div', 'sc-section-header');
		wsHeader.appendChild(el('h3', 'sc-section-title', 'Shared Workspace'));
		wsHeader.appendChild(el('span', 'sc-badge', 'Preview'));
		wsCard.appendChild(wsHeader);

		if (!room.sharedWorkspace || room.sharedWorkspace.length === 0) {
			wsCard.appendChild(el('div', 'sc-empty', 'No workspace folder open in VS Code.'));
		} else {
			const wsList = el('div', 'sc-list');
			room.sharedWorkspace.forEach(function (item) {
				const row = el('div', 'sc-workspace-item');
				row.appendChild(el('span', 'sc-workspace-name', item.name));
				row.appendChild(el('span', 'sc-badge', item.access));
				wsList.appendChild(row);
			});
			wsCard.appendChild(wsList);
		}
		fragment.appendChild(wsCard);

		const leaveBtn = el('button', 'sc-btn sc-btn-danger', 'Leave Room');
		leaveBtn.type = 'button';
		leaveBtn.addEventListener('click', function () {
			post('leaveRoom');
		});
		fragment.appendChild(leaveBtn);

		return fragment;
	}

	function render() {
		if (!root) {
			return;
		}
		root.innerHTML = '';

		const container = el('div', 'sc-container');
		container.appendChild(renderHeader());

		const errBanner = renderErrorBanner();
		if (errBanner) {
			container.appendChild(errBanner);
		}

		if (currentState.loading || !currentState.snapshot) {
			container.appendChild(el('div', 'sc-loading', 'Loading Syncode...'));
		} else if (currentState.snapshot.activeRoom) {
			container.appendChild(renderActiveRoom(currentState.snapshot.activeRoom));
		} else {
			container.appendChild(renderHome(currentState.snapshot));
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
			currentState.snapshot = message.payload;
			render();
		} else if (message.type === 'error') {
			currentState.loading = false;
			currentState.error = typeof message.payload === 'string' ? message.payload : 'An unexpected UI error occurred.';
			render();
		}
	});

	render();
	post('ready');
})();
`;
}
