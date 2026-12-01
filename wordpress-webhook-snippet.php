<?php
/**
 * ABC Opportunities – Instant Sync Trigger for applynow.co.zw (WordPress)
 *
 * When you publish a post on applynow.co.zw, this snippet immediately tells
 * GitHub Actions to fetch the new post, rebuild ABC Opportunities, and deploy
 * live to Firebase Hosting (no waiting for the scheduled timer!).
 *
 * Installation on applynow.co.zw:
 *   Option A: Paste into the "WPCode" or "Code Snippets" WordPress plugin.
 *   Option B: Upload as wp-content/mu-plugins/abc-instant-sync.php
 *
 * Replace YOUR_GITHUB_PAT below with a Fine-Grained GitHub Token that has
 * "Actions: Read & Write" (or "Contents: Read & Write") on abc-opportunities.
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('transition_post_status', function ($new_status, $old_status, $post) {
    if ($new_status !== 'publish' || $old_status === 'publish') {
        return;
    }
    if (!$post || $post->post_type !== 'post') {
        return;
    }

    $github_owner = 'takundak101-source';
    $github_repo  = 'abc-opportunities';
    $github_token = 'YOUR_GITHUB_PAT';

    wp_remote_post("https://api.github.com/repos/{$github_owner}/{$github_repo}/dispatches", [
        'blocking' => false,
        'timeout'  => 5,
        'headers'  => [
            'Accept'        => 'application/vnd.github+json',
            'Authorization' => 'Bearer ' . $github_token,
            'User-Agent'    => 'ApplyNow-WordPress-Sync/1.0',
            'Content-Type'  => 'application/json',
        ],
        'body' => wp_json_encode([
            'event_type'     => 'abc-new-post',
            'client_payload' => [
                'post_id' => $post->ID,
                'slug'    => $post->post_name,
            ],
        ]),
    ]);
}, 10, 3);
