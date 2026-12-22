# Trying the plugin without Apollo

`tutorial-plugin.js` is a small tutorial plugin written by hand, so it needs no
build. `config.json` is a JBrowse config that loads it with the Tutorials plugin
and the volvox test data.

1. Build this plugin and serve the repository on port 9001:

   ```sh
   yarn build
   yarn start:server
   ```

2. Make a JBrowse Web 5.0.0-rc.2 next to the volvox data, and copy in the
   config:

   ```sh
   npx @jbrowse/cli@5.0.0-rc.2 create /path/to/jbrowse --tag v5.0.0-rc.2
   mkdir /path/to/jbrowse/volvox
   cd /path/to/jbrowse-components   # a checkout of GMOD/jbrowse-components
   git archive v5.0.0-rc.2 test_data/volvox/volvox.2bit \
     test_data/volvox/volvox.sort.gff3.gz \
     test_data/volvox/volvox.sort.gff3.gz.tbi |
     tar -x --strip-components=2 -C /path/to/jbrowse/volvox
   cp config.json /path/to/jbrowse/config.json
   ```

3. Serve it, for example with `npx serve -l 9000 /path/to/jbrowse`, and open
   <http://localhost:9000/?config=config.json>.

The card opens with the "JBrowse basics" tutorial. Its settings use their own
`storageKey`, so "Don't show again" here doesn't hide tutorials on other JBrowse
sites on localhost.
