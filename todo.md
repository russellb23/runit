- [x] Like add-user, remove user functionality under User's and channels
- [x] Ability to choose channels such as phone, mobile, e-mail, whatsapp, discord, 
    slack
- [x] Remove escalation policy option under Escalation policies
- [x] Under on-call schedules:
    Responder handled in rotation should enable user choice from the registered
        users and those who have not been in another team!
- [x] On-call schedule should go into the DB schema
- [x] Run-test flow should be demo
- [x] Analysis screen should be on the landing page. The real-time graph should be 
over the top of the tiles replacing Total number of incident relays.
- [x] Fix "Open incidents", "All severity" drop-down fonts.
- [x] List of Incident relays should be configurable (like, 10, 20 ,50 etc.,)
- [x] Resolution should be made mandatory without which the it should not be
possible to complete a relay.
- [x] Assign an incident relay to any user from the landing/home screen.
- [x] Only team leader should be able to assign to others without their permission.
- [x] Mistakenly assigned relays should have the feature to raise a spike to team 
    lead.
- [x] Default escalation policies upon creating users and groups.
- [x] Shift scheduling and planning (default, algorithmic)
- [x] Duplicate relay removal
- [x] Anomaly detection of relays
- [x] Escalation policies should be relay routes
- [x] Relay grouping (rule based and algorithm based-NLP)
- [ ] Connectors (increase the number of available connectors and define formats)
- [x] Default and mandatory fields for an integration
- [x] Only in-bound connections for now
- [x] Integrations should be named Connections
- [x] Incident alerts should be incident relays.
- [x] Mean turn around time by user, team/group
- [x] Mean time to complete a run by user, team/group
- [x] leader-board of users by numbers, mttr, mtat
- [x] Group navigations into 4-5 navigation groups.
- [x] Role-based configuration options (functional-api:frontend-UI).
- [x] Automated relay creation based on incident type, characteristics (NLP) 
    over-riding default/created relay routes under anomalous situations.
- [ ] Use API keys to authenticate tenant-wise requests
- [ ] Enable Update function under escalation policy
- [ ] Default relay routes should have edit and copy function so new routes can
    be created using the default routes.
- [ ] Default routes should only be created for Groups/Teams and not for each
    user
- [ ] Recovery of accounts
- [ ] Default should be collapsed state for all navigations
- [ ] Users and Channels: option to display as grid/list alphabetically/list by
    user added sequence/reverse alphabetic sequence
- [ ] Make e-mail channel for all the users a mandatory when registering them
- [ ] Change relays back to incidents. And alerts should be relays
- [ ] Link e-mail to specific roles such as responder, viewer, owner etc.,
- [ ] Real-time graph should plot aggregated number of alerts per unit of time 
    where unit of time should be configurable.
- [ ] Fix role based access and login:
        Upon first time login for a new tenant: create users and their roles
    and then users of the tenant should be able to login with their e-mail and 
    a default passcode for the first time and upon login they should be able to 
    change the default password to their own new password. This flow should be 
    followed. Only tenant should be using API-key and tenant should create 
    users and each user should have a profile on their own.
- [ ] Improve on-call management
- [ ] implement SLA definition and analytics
- [ ] When creating a tenant he would be the default admin for the account.
    Admin should be able to add new users with defined rules
- [ ] Password reset for an user within a particular tenant account should be 
    manageable by the tenant admin.
- [ ] Integrate a semantic matching algorithm (preferably LLM) for de-dup and
    noise suppression
- [ ] Implement semantic similarity of titles of relays(incidents) using candle 
    or rust-bert
- [ ] Integrate with a monitoring tool (develop a monitoring  tool)
- [ ] Adjustable thresholds for incident similarities using UI elements
    (sentence similarity)
- [ ] Postmortem of relays(incidents): Root Cause Analysis of incidents
- [ ] Roles/Permissions and AlertAPIs' should be in the database and not as 
    catalog as json
- [ ] A relay with no route that fires again isn't re-evaluated. Only brand-new 
    relays are. Fix this by re-evaluating the relays.
- [ ] Enable query logging for all the queries used.
- [x] Inspect login function under the "main.rs" and examine the "tenant_users" 
    table and assert there is mismatch in columns being referred in both
- [ ] Restructure Login-functions from "main.rs" to a separate module for ease 
    of maintenance.
- [ ] Explain relay-intelligence, grouping and anamoly
- [ ] Users of a tenant should be able to login once their role is defined
    during user-creation.
- [ ] RESPONSE TIMELINE should be a scrollable sub-window 
- [ ] Each tenant should have a their own independent incident numbers. Meaning
    each tenant should have their own instance of DB schema!
- [ ] An incident should be assigned before being resolved
- [ ] Explain the de-dup key: Where should the de-dup key should be given during 
    connection configuration?
- [ ] RELAY-INTELLIGENCE:
    UI has to be UX and provision to configure similarity score from the UI
    should be given. Currently only three enumerations are only possible choices
    Explain the relay-intelligence and the functionality should be intuitive.
- [ ] NEEDS YOUR ATTENTION:
    UI block should be responsive/functionally active
- [ ] While creating users their role should be chosen and they would have only those credentials defined with an edit option to add/remove credentials later
- [ ] Implement disk quotas for each user/tenant.
- [ ] Implement key binding to each connector
- [ ] Load and security testing
- [ ] Implement all the available connectors of alertOps and Pagerduty
- [ ] Implementa RCA module (pyRCA)
