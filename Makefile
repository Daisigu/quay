UUID := gnome-dock@daisigu
ZIP := $(UUID).zip
TSC := $(CURDIR)/node_modules/.bin/tsc
LANGS := ru

.PHONY: all pack install clean

all:
	$(TSC) --pretty false
	glib-compile-schemas schemas
	for lang in $(LANGS); do \
		mkdir -p locale/$$lang/LC_MESSAGES; \
		python3 po/compile_mo.py po/$$lang.po locale/$$lang/LC_MESSAGES/$(UUID).mo; \
	done

pack: all
	rm -f $(ZIP)
	cd dist && zip -r -q ../$(ZIP) .
	zip -r -q $(ZIP) metadata.json stylesheet.css schemas locale

install: pack
	gnome-extensions install --force $(ZIP)

clean:
	rm -rf dist $(ZIP) schemas/gschemas.compiled locale
