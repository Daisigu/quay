UUID := gnome-dock@bogd
ZIP := $(UUID).zip
TSC := $(CURDIR)/node_modules/.bin/tsc

.PHONY: all pack install clean

all:
	$(TSC) --pretty false
	glib-compile-schemas schemas

pack: all
	rm -f $(ZIP)
	cd dist && zip -r -q ../$(ZIP) .
	zip -r -q $(ZIP) metadata.json stylesheet.css schemas

install: pack
	gnome-extensions install --force $(ZIP)

clean:
	rm -rf dist $(ZIP) schemas/gschemas.compiled
