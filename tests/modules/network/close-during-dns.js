/*---
description: HTTP and WebSocket clients ignore DNS callbacks after close
flags: [module]
---*/

import HTTPClient from "embedded:network/http/client";
import WebSocketClient from "embedded:network/websocket/client";

function check(Client, result, cancel, canClose) {
	let lookup, sockets = 0, socketCloses = 0, dnsCloses = 0, errors = 0, done = 0, closes = 0;

	class Resolver {
		resolve(options) {
			lookup = options;
		}
	}
	if (canClose)
		Resolver.prototype.close = function() { dnsCloses++; };

	class Socket {
		constructor() {
			sockets++;
		}
		close() {
			socketCloses++;
		}
	}

	const client = new Client({
		host: "example.test",
		path: "/",
		dns: {io: Resolver},
		socket: {io: Socket},
		onError() { errors++; },
		onClose() { closes++; }
	});
	if (Client === HTTPClient)
		client.request({path: "/", onDone() { done++; }});

	if (cancel) {
		client.close();
		client.close();
	}
	// Deliver even if the resolver was closed, as if already queued.
	lookup[result](lookup.host, "192.0.2.1");
	const connected = !cancel && (result === "onResolved");
	const failed = !cancel && (result === "onError");
	assert.sameValue(sockets, connected ? 1 : 0, "socket creation");
	assert.sameValue(errors, failed ? 1 : 0, "client errors");
	assert.sameValue(done, (failed && (Client === HTTPClient)) ? 1 : 0, "request completion");
	assert.sameValue(closes, 0, "unexpected close notification");
	assert.sameValue(dnsCloses, (cancel && canClose) ? 1 : 0, "pending DNS cancellation");
	client.close();
	assert.sameValue(socketCloses, sockets, "socket cleanup");
}

for (const Client of [HTTPClient, WebSocketClient]) {
	for (const result of ["onResolved", "onError"]) {
		check(Client, result, true, false);
		check(Client, result, true, true);
		check(Client, result, false, true);
	}
}
