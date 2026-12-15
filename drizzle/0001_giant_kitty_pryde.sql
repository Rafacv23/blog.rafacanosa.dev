CREATE TABLE `sent_posts` (
	`slug` text PRIMARY KEY NOT NULL,
	`sent_at` integer DEFAULT (unixepoch()) NOT NULL
);
