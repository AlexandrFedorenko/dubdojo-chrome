# Release plan

DubDojo 1.0.3 is a local release candidate for desktop Chrome. The first release focuses on YouTube watch pages and Udemy lessons with English captions. Other HTML5 players are experimental.

## Before publication

- Complete the [manual checks](docs/platform-testing.md) on ordinary YouTube captions and Udemy lessons. Verify original volume restoration after Stop, seeking, navigation and closing the panel.
- Check the [phonemizer source and build procedure](docs/licensing.md) against the bundled files.
- Confirm that the [release archive](scripts/package_source.py) rebuilds the same Store ZIP.
- Publish the corresponding source, privacy page and support contact as described in the [store checklist](docs/store-release.md).

## After release

Prioritize reproducible playback and accessibility issues. Add a site to the supported list only after verifying the complete playback flow on that site.
