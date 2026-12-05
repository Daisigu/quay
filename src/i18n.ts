// SPDX-License-Identifier: GPL-2.0-or-later

import Gettext from 'gettext';

const DOMAIN = 'gnome-dock@daisigu';

// Source strings are English. initTranslations() binds this domain to
// locale/, and gettext returns the source string when no catalog matches.
export function translate(message: string): string {
    return Gettext.dgettext(DOMAIN, message);
}
