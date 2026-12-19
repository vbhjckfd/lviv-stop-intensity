# Node is pinned in .nvmrc. nvm is a shell function, so each recipe sources it;
# without nvm, whatever node is on PATH is used.
NVM_SH := $(or $(NVM_DIR),$(HOME)/.nvm)/nvm.sh
NODE := $(shell test -s "$(NVM_SH)" && echo '. "$(NVM_SH)" && nvm use --silent &&')

.PHONY: deploy test observed

# Download the latest timetable, rebuild the table and publish it.
deploy:
	$(NODE) npm run deploy

test:
	$(NODE) npm test

# Recount the vehicles GPS saw at each stop. Needs a gtfs-eta checkout next to this one, pandas and pyarrow.
observed:
	python3 src/observed.py ../gtfs-eta
