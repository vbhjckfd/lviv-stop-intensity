# Node is pinned in .nvmrc. nvm is a shell function, so each recipe sources it;
# without nvm, whatever node is on PATH is used.
NVM_SH := $(or $(NVM_DIR),$(HOME)/.nvm)/nvm.sh
NODE := $(shell test -s "$(NVM_SH)" && echo '. "$(NVM_SH)" && nvm use --silent &&')

.PHONY: deploy test

# Download the latest timetable, rebuild the table and publish it.
deploy:
	$(NODE) npm run deploy

test:
	$(NODE) npm test
